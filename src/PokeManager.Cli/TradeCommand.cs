using System.Diagnostics;
using PokeManager.Core.Azahar;
using PokeManager.Core.Backups;
using PokeManager.Core.Localization;
using PokeManager.Core.Trade;

namespace PokeManager.Cli;

/// <summary>Runs the main Azahar profile and a disposable one side by side, joined through a local room.</summary>
public static class TradeCommand
{
    public static async Task<int> RunAsync(Arguments args, CliContext context)
    {
        var gameName = args.Next();
        var source = TradeSource.Parse(args.Option("source"));
        var romOption = args.Option("rom");
        var port = args.IntOption("port", TradeLauncher.DefaultPort);
        var keep = args.Flag("keep");
        var noRoom = args.Flag("no-room");
        args.EnsureConsumed();

        var install = context.RequireInstall();
        if (install.Executable is null)
            throw new TradeException("cli.trade.noExe");
        if (AzaharInstall.IsRunning())
            throw new TradeException("cli.trade.running");

        var game = context.RequireAzaharGame(gameName);
        var rom = romOption ?? RomFinder.Find(install, game.TitleId);
        if (romOption is not null && !File.Exists(romOption))
            throw new TradeException("cli.trade.noRom", romOption);

        var backups = new BackupService(context.Paths);
        var launcher = new TradeLauncher(context.Paths, backups);

        var backup = backups.Create(game, BackupReason.BeforeTrade);
        Console.WriteLine(context.T("cli.trade.safetyBackup", backup.Id));

        Console.WriteLine(context.T("cli.trade.preparing"));
        var profile = launcher.PrepareProfile(install, game, source, port);
        TradeLauncher.ConfigureMainInstance(install, port);

        Process? room = null;
        Process? main = null;
        Process? disposable = null;
        try
        {
            if (!noRoom)
            {
                if (install.RoomExecutable is null)
                {
                    Console.WriteLine(context.T("cli.trade.noRoomExe"));
                }
                else
                {
                    var roomInfo = new ProcessStartInfo(install.RoomExecutable)
                    {
                        UseShellExecute = false,
                        RedirectStandardOutput = true,
                        RedirectStandardError = true,
                        RedirectStandardInput = true,
                        WorkingDirectory = profile.InstanceDir,
                    };
                    foreach (var argument in TradeLauncher.RoomArguments(game, port))
                        roomInfo.ArgumentList.Add(argument);
                    room = Process.Start(roomInfo);
                    room?.BeginOutputReadLine();
                    room?.BeginErrorReadLine();
                    await Task.Delay(700);
                    if (room is null || room.HasExited)
                    {
                        Console.WriteLine(context.T("cli.trade.roomFailed", port));
                        room = null;
                    }
                    else
                    {
                        Console.WriteLine(context.T("cli.trade.roomOn", port));
                    }
                }
            }

            main = Process.Start(TradeLauncher.CreateStartInfo(install.Executable, Path.GetDirectoryName(install.Executable)!, rom));
            disposable = Process.Start(TradeLauncher.CreateStartInfo(profile.Executable!, profile.WorkingDir, rom, profile.Environment));
            if (main is null || disposable is null)
                throw new TradeException("cli.trade.launchFailed");

            Console.WriteLine();
            Console.WriteLine(context.T("cli.trade.twoWindows"));
            Console.WriteLine(context.T("cli.trade.mainWindow", game.GameName, game.TrainerName));
            Console.WriteLine(context.T("cli.trade.disposableWindow", DescribeSource(source, context)));
            if (rom is null)
                Console.WriteLine(context.T("cli.trade.romMissing"));
            Console.WriteLine();
            Console.WriteLine(context.T("cli.trade.connect"));
            Console.WriteLine(context.T("cli.trade.prefilled", port, TradeLauncher.MainNickname, TradeLauncher.DisposableNickname));
            Console.WriteLine(context.T("cli.trade.thenTrade"));
            if (!profile.ConsoleIdRegenerated)
                Console.WriteLine(context.T("cli.trade.consoleId"));
            Console.WriteLine();
            Console.WriteLine(context.T("cli.trade.finish"));

            using var cancel = new CancellationTokenSource();
            Console.CancelKeyPress += (_, e) =>
            {
                e.Cancel = true;
                cancel.Cancel();
            };
            try
            {
                await Task.WhenAll(main.WaitForExitAsync(cancel.Token), disposable.WaitForExitAsync(cancel.Token));
            }
            catch (OperationCanceledException)
            {
                Console.WriteLine(context.T("cli.trade.cancelled"));
            }
        }
        finally
        {
            Kill(disposable);
            Kill(room);
            if (keep)
            {
                Console.WriteLine(context.T("cli.trade.kept", profile.InstanceDir));
            }
            else
            {
                try
                {
                    launcher.Cleanup(profile);
                    Console.WriteLine(context.T("cli.trade.cleaned"));
                }
                catch (Exception e) when (e is IOException or UnauthorizedAccessException)
                {
                    Console.WriteLine(context.T("cli.trade.cleanFailed", e.Message, profile.InstanceDir));
                }
            }
        }

        Console.WriteLine(context.T("cli.trade.restoreHint", backup.Id));
        return 0;
    }

    private static string DescribeSource(TradeSource source, CliContext context) => source.Kind switch
    {
        TradeSourceKind.Main => context.T("cli.trade.sourceMain"),
        TradeSourceKind.Backup => context.T("cli.trade.sourceBackup", source.BackupId),
        _ => context.T("cli.trade.sourceEmpty"),
    };

    private static void Kill(Process? process)
    {
        if (process is null)
            return;
        try
        {
            if (!process.HasExited)
            {
                process.Kill(entireProcessTree: true);
                process.WaitForExit(5000);
            }
        }
        catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception)
        {
            // Already gone.
        }
        finally
        {
            process.Dispose();
        }
    }
}
