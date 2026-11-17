using System.Diagnostics;
using PokeManager.Core.Azahar;
using PokeManager.Core.Localization;
using PokeManager.Core.Backups;

namespace PokeManager.Core.Trade;

public enum TradeSourceKind { Main, Backup, Empty }

/// <summary>Which save the disposable instance starts with.</summary>
public sealed record TradeSource(TradeSourceKind Kind, string? BackupId = null)
{
    public static TradeSource Parse(string? text)
    {
        if (string.IsNullOrWhiteSpace(text) || text.Equals("main", StringComparison.OrdinalIgnoreCase))
            return new TradeSource(TradeSourceKind.Main);
        if (text.Equals("empty", StringComparison.OrdinalIgnoreCase))
            return new TradeSource(TradeSourceKind.Empty);
        if (text.StartsWith("backup:", StringComparison.OrdinalIgnoreCase) && text.Length > "backup:".Length)
            return new TradeSource(TradeSourceKind.Backup, text["backup:".Length..]);
        throw new TradeException("trade.badSource", text);
    }
}

public sealed class TradeException : LocalizedException
{
    public TradeException(string key, params object?[] args) : base(key, Texts.DefaultLanguage, args) { }

    public TradeException(string key, string language, object?[] args) : base(key, language, args) { }
}

/// <summary>A throwaway Azahar profile, isolated from the main one.</summary>
public sealed record TradeProfile(
    string InstanceDir,
    string UserDir,
    string ConfigFile,
    string? Executable,
    string WorkingDir,
    IReadOnlyDictionary<string, string> Environment,
    string DataDir,
    bool ConsoleIdRegenerated);

/// <summary>
/// Prepares a second, disposable Azahar instance so the user can trade with themselves.
/// Azahar has no "user directory" option: on Windows it uses a "user" folder next to the executable,
/// elsewhere it follows the XDG_* variables. Both are used here to keep the main profile untouched.
/// </summary>
public sealed class TradeLauncher(AppPaths paths, BackupService backups)
{
    public const int DefaultPort = 24872;
    public const string MainNickname = "Principal";
    public const string DisposableNickname = "Desechable";
    private const string LinuxDirName = "azahar-emu";

    public TradeProfile PrepareProfile(AzaharInstall main, GameEntry game, TradeSource source, int port = DefaultPort, bool? windowsLayout = null)
    {
        var useWindowsLayout = windowsLayout ?? OperatingSystem.IsWindows();
        var instanceDir = Path.Combine(paths.InstancesDir, $"trade-{DateTime.Now:yyyyMMdd-HHmmss}");
        if (Directory.Exists(instanceDir))
            SafeDeleteTree(instanceDir);
        Directory.CreateDirectory(instanceDir);

        string userDir, configFile, workingDir;
        string? executable = main.Executable;
        var environment = new Dictionary<string, string>();

        if (useWindowsLayout)
        {
            // Portable mode: a private copy of the program with a "user" folder beside it.
            var binDir = Path.Combine(instanceDir, "bin");
            Directory.CreateDirectory(binDir);
            if (main.Executable is not null)
            {
                CopyProgramFiles(Path.GetDirectoryName(main.Executable)!, binDir);
                executable = Path.Combine(binDir, Path.GetFileName(main.Executable));
            }
            userDir = Path.Combine(binDir, "user");
            configFile = Path.Combine(userDir, "config", "qt-config.ini");
            workingDir = binDir;
        }
        else
        {
            var data = Path.Combine(instanceDir, "data");
            var config = Path.Combine(instanceDir, "config");
            var cache = Path.Combine(instanceDir, "cache");
            Directory.CreateDirectory(cache);
            environment["XDG_DATA_HOME"] = data;
            environment["XDG_CONFIG_HOME"] = config;
            environment["XDG_CACHE_HOME"] = cache;
            userDir = Path.Combine(data, LinuxDirName);
            configFile = Path.Combine(config, LinuxDirName, "qt-config.ini");
            workingDir = instanceDir;
        }
        Directory.CreateDirectory(userDir);

        // System files the emulated console needs (Mii data, system config...). They are tiny.
        CopyIfExists(Path.Combine(main.UserDir, "sysdata"), Path.Combine(userDir, "sysdata"));
        CopyIfExists(main.NandDir, Path.Combine(userDir, "nand"));

        var ini = File.Exists(main.ConfigFile) ? QtIni.Load(main.ConfigFile) : QtIni.Empty;
        // Never let the disposable profile point at the main SD card.
        ini.Set("Data%20Storage", "use_custom_storage", "false");
        ApplyMultiplayer(ini, port);
        ini.Save(configFile);

        var dataDir = PopulateSdCard(main, game, source, Path.Combine(userDir, "sdmc"));
        var regenerated = ConsoleIdPatcher.Regenerate(ConsoleIdPatcher.GetConfigPath(Path.Combine(userDir, "nand")));

        return new TradeProfile(instanceDir, userDir, configFile, executable, workingDir, environment, dataDir, regenerated);
    }

    /// <summary>Pre-fills the address and port of the "direct connect" dialog of the main instance.</summary>
    public static void ConfigureMainInstance(AzaharInstall main, int port = DefaultPort)
    {
        if (!File.Exists(main.ConfigFile))
            return;
        var ini = QtIni.Load(main.ConfigFile);
        ApplyMultiplayer(ini, port);
        ini.Save(main.ConfigFile);
    }

    public void Cleanup(TradeProfile profile)
    {
        if (Directory.Exists(profile.InstanceDir))
            SafeDeleteTree(profile.InstanceDir);
    }

    /// <summary>Arguments for the local room server both instances connect to.</summary>
    public static IReadOnlyList<string> RoomArguments(GameEntry game, int port = DefaultPort) =>
    [
        "--room-name", "Poke Manager",
        "--preferred-app", game.GameName,
        "--preferred-app-id", Convert.ToUInt64(game.TitleId, 16).ToString(),
        "--port", port.ToString(),
        "--max_members", "4",
    ];

    public static ProcessStartInfo CreateStartInfo(string executable, string workingDir, string? romPath, IReadOnlyDictionary<string, string>? environment = null)
    {
        var info = new ProcessStartInfo(executable) { WorkingDirectory = workingDir, UseShellExecute = false };
        if (romPath is not null)
            info.ArgumentList.Add(romPath);
        foreach (var (key, value) in environment ?? new Dictionary<string, string>())
            info.Environment[key] = value;
        return info;
    }

    /// <summary>Azahar keeps the room address and port in its config; the nickname is typed in the dialog and not stored.</summary>
    private static void ApplyMultiplayer(QtIni ini, int port)
    {
        ini.Set("UI", @"Multiplayer\ip", "127.0.0.1");
        ini.Set("UI", @"Multiplayer\port", port.ToString());
    }

    /// <summary>Recreates the game's place on the SD card with the chosen save. Returns the save data directory.</summary>
    private string PopulateSdCard(AzaharInstall main, GameEntry game, TradeSource source, string sdmcDir)
    {
        var relativeTitle = Path.GetRelativePath(main.SdmcDir, game.TitleDir);
        if (relativeTitle.StartsWith("..", StringComparison.Ordinal) || Path.IsPathRooted(relativeTitle))
            throw new TradeException("trade.notInSd");

        var titleDir = Path.Combine(sdmcDir, relativeTitle);
        var dataDir = Path.Combine(titleDir, "data");
        Directory.CreateDirectory(titleDir);

        var extData = game.ExtDataDir is null ? null : Path.Combine(sdmcDir, Path.GetRelativePath(main.SdmcDir, game.ExtDataDir));

        switch (source.Kind)
        {
            case TradeSourceKind.Main:
                BackupService.CopyDirectory(game.DataDir, dataDir);
                if (extData is not null)
                    CopyIfExists(game.ExtDataDir!, extData);
                break;
            case TradeSourceKind.Backup:
                var manifest = backups.Get(source.BackupId!);
                if (!manifest.TitleId.Equals(game.TitleId, StringComparison.OrdinalIgnoreCase))
                    throw new TradeException("trade.otherGame", manifest.Id, manifest.GameName);
                backups.ExtractTo(manifest.Id, dataDir, extData);
                break;
            case TradeSourceKind.Empty:
                break;
        }

        // Installed games keep their files on the SD card too: share them instead of copying gigabytes.
        var content = Path.Combine(game.TitleDir, "content");
        if (Directory.Exists(content))
            LinkOrCopy(content, Path.Combine(titleDir, "content"));

        // Updates and DLC of the same game live under sibling "title/<type>" folders.
        var low = Path.GetFileName(game.TitleDir);
        var titleRoot = Path.GetDirectoryName(Path.GetDirectoryName(game.TitleDir))!;
        foreach (var typeDir in Directory.GetDirectories(titleRoot))
        {
            var sibling = Path.Combine(typeDir, low);
            if (!Directory.Exists(sibling) || Path.GetFullPath(sibling) == Path.GetFullPath(game.TitleDir))
                continue;
            var target = Path.Combine(sdmcDir, Path.GetRelativePath(main.SdmcDir, sibling));
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            LinkOrCopy(sibling, target);
        }

        return dataDir;
    }

    private static void CopyProgramFiles(string source, string destination)
    {
        var userDir = Path.Combine(source, "user");
        foreach (var dir in Directory.GetDirectories(source, "*", SearchOption.AllDirectories))
        {
            if (IsInside(dir, userDir))
                continue;
            Directory.CreateDirectory(Path.Combine(destination, Path.GetRelativePath(source, dir)));
        }
        foreach (var file in Directory.GetFiles(source, "*", SearchOption.AllDirectories))
        {
            if (IsInside(file, userDir))
                continue;
            File.Copy(file, Path.Combine(destination, Path.GetRelativePath(source, file)), overwrite: true);
        }
    }

    private static bool IsInside(string path, string root) =>
        path.Equals(root, StringComparison.OrdinalIgnoreCase)
        || path.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase);

    private static void CopyIfExists(string source, string destination)
    {
        if (Directory.Exists(source))
            BackupService.CopyDirectory(source, destination);
    }

    private static void LinkOrCopy(string source, string link)
    {
        try
        {
            Directory.CreateSymbolicLink(link, source);
            return;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // Symbolic links need extra privileges on Windows; a junction does not.
        }

        if (OperatingSystem.IsWindows() && TryCreateJunction(source, link))
            return;
        BackupService.CopyDirectory(source, link);
    }

    private static bool TryCreateJunction(string source, string link)
    {
        try
        {
            var info = new ProcessStartInfo("cmd.exe") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
            info.ArgumentList.Add("/c");
            info.ArgumentList.Add("mklink");
            info.ArgumentList.Add("/J");
            info.ArgumentList.Add(link);
            info.ArgumentList.Add(source);
            using var process = Process.Start(info);
            if (process is null)
                return false;
            process.WaitForExit(10_000);
            return process.HasExited && process.ExitCode == 0 && Directory.Exists(link);
        }
        catch (Exception e) when (e is IOException or System.ComponentModel.Win32Exception or InvalidOperationException)
        {
            return false;
        }
    }

    /// <summary>
    /// Deletes a directory tree without ever descending into links: a link is removed, its target is left alone.
    /// The disposable profile links to the real game files, so this matters.
    /// </summary>
    public static void SafeDeleteTree(string dir)
    {
        var info = new DirectoryInfo(dir);
        if (!info.Exists)
            return;
        if (info.Attributes.HasFlag(FileAttributes.ReparsePoint))
        {
            info.Delete();
            return;
        }
        foreach (var child in info.GetDirectories())
            SafeDeleteTree(child.FullName);
        foreach (var file in info.GetFiles())
        {
            file.Attributes = FileAttributes.Normal;
            file.Delete();
        }
        info.Delete();
    }
}
