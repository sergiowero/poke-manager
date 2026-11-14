using System.Diagnostics;

namespace PokeManager.Core.Azahar;

/// <summary>Resolved locations of an Azahar installation and its user data.</summary>
public sealed record AzaharInstall(
    string UserDir,
    string ConfigFile,
    string SdmcDir,
    string NandDir,
    string? Executable,
    string? RoomExecutable,
    IReadOnlyList<string> GameDirs)
{
    public const string UserDirEnvVar = "POKE_MANAGER_AZAHAR_USER";
    public const string ExeEnvVar = "POKE_MANAGER_AZAHAR";

    /// <summary>Linux uses "azahar-emu" for its XDG folders; Windows and macOS use "Azahar".</summary>
    private const string LinuxDirName = "azahar-emu";

    /// <summary>Finds Azahar on this machine. Returns null when no user directory exists.</summary>
    public static AzaharInstall? Locate(string? userDirOverride = null, string? exeOverride = null)
    {
        var exe = FindExecutable(exeOverride);
        var userDir = userDirOverride
            ?? Environment.GetEnvironmentVariable(UserDirEnvVar)
            ?? CandidateUserDirs(exe).FirstOrDefault(Directory.Exists);
        if (userDir is null || !Directory.Exists(userDir))
            return null;
        return FromUserDir(userDir, exe);
    }

    /// <summary>Builds an install description from a known user directory (also used for trade profiles and tests).</summary>
    public static AzaharInstall FromUserDir(string userDir, string? exe = null)
    {
        userDir = Path.GetFullPath(userDir);
        var config = CandidateConfigFiles(userDir).FirstOrDefault(File.Exists)
            ?? Path.Combine(userDir, "config", "qt-config.ini");
        var ini = File.Exists(config) ? QtIni.Load(config) : QtIni.Empty;

        var sdmc = Path.Combine(userDir, "sdmc");
        var nand = Path.Combine(userDir, "nand");
        if (ini.GetBool("Data%20Storage", "use_custom_storage"))
        {
            var customSdmc = ini.Get("Data%20Storage", "sdmc_directory");
            var customNand = ini.Get("Data%20Storage", "nand_directory");
            if (!string.IsNullOrWhiteSpace(customSdmc)) sdmc = customSdmc;
            if (!string.IsNullOrWhiteSpace(customNand)) nand = customNand;
        }

        var gameDirs = new List<string>();
        var count = int.TryParse(ini.Get("UI", @"Paths\gamedirs\size"), out var n) ? n : 0;
        for (var i = 1; i <= count; i++)
        {
            var dir = ini.Get("UI", $@"Paths\gamedirs\{i}\path");
            if (!string.IsNullOrWhiteSpace(dir) && dir is not ("INSTALLED" or "SYSTEM"))
                gameDirs.Add(dir);
        }
        var roms = ini.Get("UI", @"Paths\romsPath");
        if (!string.IsNullOrWhiteSpace(roms) && !gameDirs.Contains(roms))
            gameDirs.Add(roms);

        return new AzaharInstall(
            userDir, config,
            Path.GetFullPath(sdmc), Path.GetFullPath(nand),
            exe, FindRoomExecutable(exe), gameDirs);
    }

    public static bool IsRunning()
    {
        try
        {
            return Process.GetProcesses().Any(p =>
            {
                try { return IsAzaharProcessName(p.ProcessName); }
                catch { return false; }
            });
        }
        catch
        {
            return false;
        }
    }

    internal static bool IsAzaharProcessName(string name) =>
        name.Equals("azahar", StringComparison.OrdinalIgnoreCase)
        || name.Equals("azahar-qt", StringComparison.OrdinalIgnoreCase);

    private static IEnumerable<string> CandidateUserDirs(string? exe)
    {
        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        if (exe is not null && Path.GetDirectoryName(exe) is { } exeDir)
            yield return Path.Combine(exeDir, "user"); // portable mode

        if (OperatingSystem.IsWindows())
        {
            yield return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Azahar");
            yield break;
        }

        var xdgData = Environment.GetEnvironmentVariable("XDG_DATA_HOME");
        if (!string.IsNullOrEmpty(xdgData))
            yield return Path.Combine(xdgData, LinuxDirName);
        yield return Path.Combine(home, ".local", "share", LinuxDirName);

        if (OperatingSystem.IsMacOS())
            yield return Path.Combine(home, "Library", "Application Support", "Azahar");
        else
            yield return Path.Combine(home, ".var", "app", "org.azahar_emu.Azahar", "data", LinuxDirName); // Flatpak
    }

    private static IEnumerable<string> CandidateConfigFiles(string userDir)
    {
        yield return Path.Combine(userDir, "config", "qt-config.ini");
        if (OperatingSystem.IsWindows())
            yield break;

        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        var xdgConfig = Environment.GetEnvironmentVariable("XDG_CONFIG_HOME");
        if (!string.IsNullOrEmpty(xdgConfig))
            yield return Path.Combine(xdgConfig, LinuxDirName, "qt-config.ini");
        yield return Path.Combine(home, ".config", LinuxDirName, "qt-config.ini");
        yield return Path.Combine(home, ".var", "app", "org.azahar_emu.Azahar", "config", LinuxDirName, "qt-config.ini");
    }

    private static string? FindExecutable(string? exeOverride)
    {
        var explicitPath = exeOverride ?? Environment.GetEnvironmentVariable(ExeEnvVar);
        if (!string.IsNullOrWhiteSpace(explicitPath))
            return File.Exists(explicitPath) ? Path.GetFullPath(explicitPath) : null;

        var candidates = new List<string>();
        if (OperatingSystem.IsWindows())
        {
            candidates.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Azahar", "azahar.exe"));
            candidates.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Azahar", "azahar.exe"));
        }
        else if (OperatingSystem.IsMacOS())
        {
            var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            candidates.Add("/Applications/Azahar.app/Contents/MacOS/azahar");
            candidates.Add(Path.Combine(home, "Applications", "Azahar.app", "Contents", "MacOS", "azahar"));
        }
        else
        {
            candidates.Add("/usr/bin/azahar");
            candidates.Add("/usr/local/bin/azahar");
        }

        var fileName = OperatingSystem.IsWindows() ? "azahar.exe" : "azahar";
        foreach (var dir in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries))
            candidates.Add(Path.Combine(dir, fileName));

        return candidates.FirstOrDefault(File.Exists);
    }

    private static string? FindRoomExecutable(string? exe)
    {
        if (exe is null || Path.GetDirectoryName(exe) is not { } dir)
            return null;
        var name = OperatingSystem.IsWindows() ? "azahar-room.exe" : "azahar-room";
        var path = Path.Combine(dir, name);
        return File.Exists(path) ? path : null;
    }
}
