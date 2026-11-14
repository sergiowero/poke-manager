using System.Diagnostics;
using PokeManager.Core.Azahar;
using PokeManager.Core.Backups;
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
            throw new TradeException("No se encontró el ejecutable de Azahar. Indícalo con --azahar-exe.");
        if (AzaharInstall.IsRunning())
            throw new TradeException("Azahar ya está abierto. Ciérralo antes de iniciar un intercambio.");

        var game = context.RequireGame(gameName);
        var rom = romOption ?? RomFinder.Find(install, game.TitleId);
        if (romOption is not null && !File.Exists(romOption))
            throw new TradeException($"No existe el ROM indicado: {romOption}");

        var backups = new BackupService(context.Paths);
        var launcher = new TradeLauncher(context.Paths, backups);

        var backup = backups.Create(game, BackupReason.BeforeTrade);
        Console.WriteLine($"Backup de seguridad creado: {backup.Id}");

        Console.WriteLine("Preparando la instancia desechable...");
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
                    Console.WriteLine("Aviso: no se encontró azahar-room. Crea la sala desde la instancia principal (Multijugador → Crear sala).");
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
                        Console.WriteLine($"Aviso: la sala local no arrancó (¿puerto {port} ocupado?). Crea la sala desde la instancia principal.");
                        room = null;
                    }
                    else
                    {
                        Console.WriteLine($"Sala local en 127.0.0.1:{port}");
                    }
                }
            }

            main = Process.Start(TradeLauncher.CreateStartInfo(install.Executable, Path.GetDirectoryName(install.Executable)!, rom));
            disposable = Process.Start(TradeLauncher.CreateStartInfo(profile.Executable!, profile.WorkingDir, rom, profile.Environment));
            if (main is null || disposable is null)
                throw new TradeException("No se pudo lanzar Azahar.");

            Console.WriteLine();
            Console.WriteLine("Dos ventanas de Azahar abiertas:");
            Console.WriteLine($"  · Principal  → tu partida real ({game.GameName}, {game.TrainerName})");
            Console.WriteLine($"  · Desechable → {DescribeSource(source)}; se borra al terminar");
            if (rom is null)
                Console.WriteLine("No se encontró el ROM en las carpetas de juegos: abre el juego a mano en ambas ventanas (o usa --rom).");
            Console.WriteLine();
            Console.WriteLine("En cada ventana: Multijugador → Conexión directa a sala (Ctrl+Shift).");
            Console.WriteLine($"La dirección 127.0.0.1 y el puerto {port} ya están rellenados. Pon un apodo distinto en cada ventana (por ejemplo \"{TradeLauncher.MainNickname}\" y \"{TradeLauncher.DisposableNickname}\"): la sala rechaza apodos repetidos.");
            Console.WriteLine("Después intercambia dentro del juego por conexión local (Festi Plaza / PSS → Intercambio).");
            if (!profile.ConsoleIdRegenerated)
                Console.WriteLine("Aviso: no se pudo cambiar el ID de consola de la instancia desechable. Si la sala la rechaza, usa en ella Emulación → Configurar → Sistema → Regenerar ID de consola.");
            Console.WriteLine();
            Console.WriteLine("Guarda en el juego y cierra las dos ventanas para terminar. Ctrl+C cierra la desechable y la sala.");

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
                Console.WriteLine("Cancelado: cerrando la instancia desechable.");
            }
        }
        finally
        {
            Kill(disposable);
            Kill(room);
            if (keep)
            {
                Console.WriteLine($"Instancia desechable conservada en: {profile.InstanceDir}");
            }
            else
            {
                try
                {
                    launcher.Cleanup(profile);
                    Console.WriteLine("Instancia desechable borrada.");
                }
                catch (Exception e) when (e is IOException or UnauthorizedAccessException)
                {
                    Console.WriteLine($"No se pudo borrar del todo la instancia desechable ({e.Message}). Bórrala a mano: {profile.InstanceDir}");
                }
            }
        }

        Console.WriteLine($"Si algo salió mal, restaura con: poke-manager backup restore {backup.Id}");
        return 0;
    }

    private static string DescribeSource(TradeSource source) => source.Kind switch
    {
        TradeSourceKind.Main => "copia de tu partida actual",
        TradeSourceKind.Backup => $"copia del backup {source.BackupId}",
        _ => "partida nueva (sin guardado)",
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
