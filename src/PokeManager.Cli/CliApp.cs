using System.Diagnostics;
using PokeManager.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Backups;
using PokeManager.Core.Dev;
using PokeManager.Core.Emulators;
using PokeManager.Core.MelonDs;
using PokeManager.Core.Localization;
using PokeManager.Core.Saves;
using PokeManager.Core.Trade;
using PokeManager.Server;

namespace PokeManager.Cli;

public static class CliApp
{
    private static readonly HashSet<string> Flags = new(StringComparer.OrdinalIgnoreCase)
    {
        "no-browser", "dev", "force", "keep", "no-room", "help", "all",
    };

    /// <summary>
    /// The language of the CLI texts: the value of <c>--lang</c> (only "es" and "en" are accepted, anything else
    /// falls back to Spanish). Found before the arguments are parsed so even a usage error is shown in it.
    /// </summary>
    public static string DetectLanguage(IReadOnlyList<string> rawArgs, out bool explicitLanguage)
    {
        explicitLanguage = false;
        for (var i = 0; i < rawArgs.Count; i++)
        {
            var arg = rawArgs[i];
            if (arg.Equals("--lang", StringComparison.OrdinalIgnoreCase))
            {
                explicitLanguage = true;
                return Texts.Normalize(i + 1 < rawArgs.Count ? rawArgs[i + 1] : null);
            }
            if (arg.StartsWith("--lang=", StringComparison.OrdinalIgnoreCase))
            {
                explicitLanguage = true;
                return Texts.Normalize(arg["--lang=".Length..]);
            }
        }
        return Texts.DefaultLanguage;
    }

    public static async Task<int> RunAsync(string[] rawArgs)
    {
        var language = DetectLanguage(rawArgs, out var explicitLanguage);
        try
        {
            var args = new Arguments(rawArgs, Flags);
            var command = args.Next();
            if (command is null or "help" || args.Flag("help"))
            {
                Console.WriteLine(Texts.Get("cli.help", language));
                return 0;
            }

            var context = new CliContext(
                new AppPaths(args.Option("data")),
                args.Option("azahar-user"),
                args.Option("azahar-exe"),
                language,
                explicitLanguage)
            {
                MelonDsConfigDir = args.Option("melonds-config"),
                MelonDsExecutable = args.Option("melonds-exe"),
                MelonDsSaveDirs = SplitDirs(args.Option("melonds-saves")),
            };
            args.Option("lang");

            return command switch
            {
                "serve" => await ServeAsync(args, context),
                "games" => Games(args, context),
                "doctor" => Doctor(args, context),
                "backup" => Backup(args, context),
                "trade" => await TradeCommand.RunAsync(args, context),
                _ => throw new UsageException("cli.unknownCommand", command),
            };
        }
        catch (UsageException e)
        {
            Console.Error.WriteLine(Texts.Get("cli.error", language, e.Localize(language)));
            Console.Error.WriteLine(Texts.Get("cli.seeHelp", language));
            return 2;
        }
        catch (Exception e) when (e is LocalizedException or IOException or UnauthorizedAccessException)
        {
            var message = e is LocalizedException localized ? localized.Localize(language) : e.Message;
            Console.Error.WriteLine(Texts.Get("cli.error", language, message));
            return 1;
        }
    }

    /// <summary>A list of folders in one option, separated like PATH (<c>;</c> on Windows, <c>:</c> elsewhere).</summary>
    private static IReadOnlyList<string> SplitDirs(string? value) =>
        value?.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries) ?? [];

    private static async Task<int> ServeAsync(Arguments args, CliContext context)
    {
        var port = args.IntOption("port", 5177);
        var noBrowser = args.Flag("no-browser");
        var dev = args.Flag("dev");
        args.EnsureConsumed();

        // In development the UI comes from Vite, so the compiled one is neither needed nor touched.
        return await ServeCommand.RunAsync(
            new ServeSettings(port, dev, noBrowser),
            context,
            dev ? null : FindWebRoot(),
            apiPort => DevUiLauncher.Launch(DevUiLauncher.CreateViteStartInfo(DevUiLauncher.FindWebFolder(AppContext.BaseDirectory), apiPort)),
            url => OpenBrowser(url, context),
            Console.Out,
            Console.Error,
            CancellationToken.None);
    }

    private static int Games(Arguments args, CliContext context)
    {
        args.EnsureConsumed();
        var games = context.RequireGames();
        if (games.Count == 0)
        {
            Console.WriteLine(context.T("cli.games.none"));
            return 0;
        }
        foreach (var game in games)
        {
            Console.WriteLine(game.Valid
                ? context.T("cli.games.valid", game.GameName, game.Version, game.Generation)
                : context.T("cli.games.invalid", game.GameName));
            Console.WriteLine(context.T("cli.games.id", game.Id));
            if (game.Valid)
                Console.WriteLine(context.T("cli.games.trainer", game.TrainerName, game.PlayTime));
            else
                Console.WriteLine(context.T("cli.games.warning", game.Problem));
            Console.WriteLine(context.T("cli.games.saved", game.LastModified));
            Console.WriteLine(context.T("cli.games.emulator", EmulatorIds.DisplayName(game.Emulator)));
            Console.WriteLine(context.T("cli.games.file", game.SavePath));
        }
        return 0;
    }

    private static int Doctor(Arguments args, CliContext context)
    {
        args.EnsureConsumed();
        var install = context.Locate();
        var melon = context.Catalog.LocateMelonDs();
        if (install is null)
            Console.WriteLine(context.T("cli.doctor.notFound"));
        else
            DoctorAzahar(install, context);
        Console.WriteLine();
        if (melon is null)
            Console.WriteLine(context.T("cli.doctor.melonDsNotFound"));
        else
            DoctorMelonDs(melon, context);
        return install is null && melon is null ? 1 : 0;
    }

    private static void DoctorMelonDs(MelonDsInstall melon, CliContext context)
    {
        Console.WriteLine(context.T("cli.doctor.melonDs"));
        Console.WriteLine(context.T("cli.doctor.config", melon.ConfigFile ?? context.T("cli.doctor.none"), ""));
        Console.WriteLine(context.T("cli.doctor.exe", melon.Executable ?? context.T("cli.doctor.melonDsExeMissing")));
        Console.WriteLine(context.T("cli.doctor.saveDirs", melon.SaveDirs.Count == 0 ? context.T("cli.doctor.none") : string.Join(", ", melon.SaveDirs)));
        Console.WriteLine(context.T("cli.doctor.melonDsRunning", context.T(context.Catalog.IsMelonDsRunning() ? "cli.doctor.yes" : "cli.doctor.no")));
        var games = MelonDsSaveDiscovery.FindGames(melon, context.Language);
        Console.WriteLine(context.T("cli.doctor.gamesCount", games.Count));
        foreach (var game in games)
            Console.WriteLine(context.T("cli.doctor.melonDsGame", game.GameName,
                game.Valid ? game.TrainerName : context.T("cli.doctor.noValidSave"), game.SavePath));
    }

    private static void DoctorAzahar(AzaharInstall install, CliContext context)
    {
        Console.WriteLine(context.T("cli.doctor.userDir", install.UserDir));
        Console.WriteLine(context.T("cli.doctor.config", install.ConfigFile, File.Exists(install.ConfigFile) ? "" : context.T("cli.doctor.configMissing")));
        Console.WriteLine(context.T("cli.doctor.sd", install.SdmcDir));
        Console.WriteLine(context.T("cli.doctor.nand", install.NandDir));
        Console.WriteLine(context.T("cli.doctor.exe", install.Executable ?? context.T("cli.doctor.exeMissing")));
        Console.WriteLine(context.T("cli.doctor.room", install.RoomExecutable ?? context.T("cli.doctor.roomMissing")));
        Console.WriteLine(context.T("cli.doctor.gameDirs", install.GameDirs.Count == 0 ? context.T("cli.doctor.none") : string.Join(", ", install.GameDirs)));
        Console.WriteLine(context.T("cli.doctor.running", context.T(AzaharInstall.IsRunning() ? "cli.doctor.yes" : "cli.doctor.no")));
        Console.WriteLine(context.T("cli.doctor.dataDir", context.Paths.DataDir));
        var games = SaveDiscovery.FindGames(install, context.Language);
        Console.WriteLine(context.T("cli.doctor.gamesCount", games.Count));
        foreach (var game in games)
            Console.WriteLine(context.T("cli.doctor.game", game.GameName,
                game.Valid ? game.TrainerName : context.T("cli.doctor.noValidSave"),
                RomFinder.Find(install, game.TitleId) ?? context.T("cli.doctor.romMissing")));
    }

    private static int Backup(Arguments args, CliContext context)
    {
        var backups = new BackupService(context.Paths);
        var action = args.Require("cli.missing.backupAction");
        switch (action)
        {
            case "create":
            {
                var gameName = args.Next();
                var label = args.Option("label");
                args.EnsureConsumed();
                var manifest = backups.Create(context.RequireGame(gameName), BackupReason.Manual, label);
                Console.WriteLine(context.T("cli.backup.created", manifest.Id, manifest.GameName, manifest.TrainerName, manifest.PlayTime));
                return 0;
            }
            case "list":
            {
                var gameName = args.Next();
                args.EnsureConsumed();
                var titleId = gameName is null ? null : context.RequireGame(gameName).TitleId;
                var list = backups.List(titleId);
                if (list.Count == 0)
                {
                    Console.WriteLine(context.T("cli.backup.none"));
                    return 0;
                }
                foreach (var m in list)
                    Console.WriteLine($"{m.Id}  {m.CreatedUtc.ToLocalTime():yyyy-MM-dd HH:mm}  {m.GameName,-22} {m.TrainerName,-12} {m.PlayTime,-10} {m.Reason}{(m.Label is null ? "" : $"  \"{m.Label}\"")}");
                return 0;
            }
            case "restore":
            {
                var id = args.Require("cli.missing.backupId");
                var force = args.Flag("force");
                args.EnsureConsumed();
                var manifest = backups.Get(id);
                var target = context.RequireGame(manifest.TitleId);
                if (!force && context.Catalog.IsRunning(target))
                    throw new BackupException(target.Emulator == EmulatorIds.MelonDs ? "cli.backup.restoreMelonDs" : "cli.backup.restoreAzahar");
                var safety = backups.Restore(id, target);
                Console.WriteLine(context.T("cli.backup.restored", manifest.Id, manifest.GameName, manifest.PlayTime));
                Console.WriteLine(context.T("cli.backup.previousState", safety.Id));
                return 0;
            }
            case "delete":
            {
                var id = args.Require("cli.missing.backupId");
                args.EnsureConsumed();
                backups.Delete(backups.Get(id).Id);
                Console.WriteLine(context.T("cli.backup.deleted", id));
                return 0;
            }
            case "prune":
            {
                var gameName = args.Next();
                var keep = args.IntOption("keep", 20);
                args.EnsureConsumed();
                var titleId = gameName is null ? null : context.RequireGame(gameName).TitleId;
                var removed = backups.PruneAutomatic(titleId, keep);
                Console.WriteLine(context.T("cli.backup.pruned", removed.Count, keep));
                return 0;
            }
            default:
                throw new UsageException("cli.unknownBackupAction", action);
        }
    }

    /// <summary>The built web UI: next to the executable when published, or web/dist when run from the repository.</summary>
    private static string? FindWebRoot()
    {
        var published = Path.Combine(AppContext.BaseDirectory, "wwwroot");
        if (File.Exists(Path.Combine(published, "index.html")))
            return published;
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
        {
            var dist = Path.Combine(dir.FullName, "web", "dist");
            if (File.Exists(Path.Combine(dist, "index.html")))
                return dist;
        }
        return null;
    }

    private static void OpenBrowser(string url, CliContext context)
    {
        try
        {
            if (OperatingSystem.IsWindows())
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            else
                Process.Start(OperatingSystem.IsMacOS() ? "open" : "xdg-open", url);
        }
        catch (Exception e) when (e is System.ComponentModel.Win32Exception or InvalidOperationException or FileNotFoundException)
        {
            Console.WriteLine(context.T("cli.browserFailed", url));
        }
    }
}

public sealed record CliContext(AppPaths Paths, string? AzaharUserDir, string? AzaharExecutable, string Language, bool ExplicitLanguage = false)
{
    public string? MelonDsConfigDir { get; init; }
    public string? MelonDsExecutable { get; init; }
    public IReadOnlyList<string> MelonDsSaveDirs { get; init; } = [];

    /// <summary>A catalog text in the CLI language.</summary>
    public string T(string key, params object?[] args) => Texts.Get(key, Language, args);

    public EmulatorCatalog Catalog => new(new EmulatorOptions
    {
        AzaharUserDir = AzaharUserDir,
        AzaharExecutable = AzaharExecutable,
        MelonDsConfigDir = MelonDsConfigDir,
        MelonDsExecutable = MelonDsExecutable,
        MelonDsSaveDirs = MelonDsSaveDirs,
    });

    public AzaharInstall? Locate() => AzaharInstall.Locate(AzaharUserDir, AzaharExecutable);

    public AzaharInstall RequireInstall() =>
        Locate() ?? throw new SaveSessionException("cli.azaharNotFound");

    /// <summary>The saves of every emulator found (Azahar and melonDS); fails when neither is found.</summary>
    public IReadOnlyList<GameEntry> RequireGames()
    {
        var backends = Catalog.Backends();
        if (backends.Count == 0)
            throw new SaveSessionException("cli.emulatorNotFound");
        return [.. backends.SelectMany(b => b.FindGames(Language))];
    }

    /// <summary>Resolves a game of any emulator by name; with no name there must be exactly one save.</summary>
    public GameEntry RequireGame(string? name) => Pick(RequireGames(), name);

    /// <summary>Like <see cref="RequireGame"/>, among Azahar's saves only (trades need Azahar).</summary>
    public GameEntry RequireAzaharGame(string? name) => Pick(SaveDiscovery.FindGames(RequireInstall(), Language), name);

    private static GameEntry Pick(IReadOnlyList<GameEntry> games, string? name)
    {
        if (name is not null)
            return SaveDiscovery.Match(games, name)
                ?? throw new SaveSessionException("cli.gameNoMatch", name);

        return games.Count switch
        {
            0 => throw new SaveSessionException("cli.noGames"),
            1 => games[0],
            _ => throw new SaveSessionException("cli.severalGames", string.Join(", ", games.Select(g => g.Valid ? g.Version : g.GameName))),
        };
    }
}
