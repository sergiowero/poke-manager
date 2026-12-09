using System.Diagnostics;

namespace PokeManager.Core.MelonDs;

/// <summary>
/// Resolved locations of a melonDS setup. melonDS keeps no save tree of its own: each game's save is a raw
/// <c>&lt;rom name&gt;.sav</c> next to the ROM, or in the folder of the <c>SaveFilePath</c> setting when it is set.
/// </summary>
public sealed record MelonDsInstall(
    string? ConfigDir,
    string? ConfigFile,
    string? Executable,
    MelonDsConfig Config,
    IReadOnlyList<string> ExtraSaveDirs)
{
    public const string ConfigDirEnvVar = "POKE_MANAGER_MELONDS_CONFIG";
    public const string SaveDirsEnvVar = "POKE_MANAGER_MELONDS_SAVES";
    public const string ExeEnvVar = "POKE_MANAGER_MELONDS";

    public const string TomlName = "melonDS.toml";
    public const string LegacyIniName = "melonDS.ini";

    /// <summary>
    /// Folders that may hold saves, existing ones only: the <c>SaveFilePath</c> folder when it is set (melonDS then
    /// saves nowhere else), otherwise the last ROM folder and the folders of the recent ROMs; then the extra folders.
    /// </summary>
    public IReadOnlyList<string> SaveDirs
    {
        get
        {
            var dirs = new List<string>();
            if (Config.SaveFilePath is { } saveDir)
            {
                dirs.Add(Resolve(saveDir));
            }
            else
            {
                if (Config.LastRomFolder is { } last)
                    dirs.Add(Resolve(last));
                foreach (var rom in Config.RecentRoms)
                    if (Path.GetDirectoryName(Resolve(rom)) is { Length: > 0 } romDir)
                        dirs.Add(romDir);
            }
            dirs.AddRange(ExtraSaveDirs.Select(Resolve));
            return [.. dirs.Where(Directory.Exists).Distinct(PathComparer)];
        }
    }

    private static StringComparer PathComparer =>
        OperatingSystem.IsWindows() || OperatingSystem.IsMacOS() ? StringComparer.OrdinalIgnoreCase : StringComparer.Ordinal;

    /// <summary>Relative paths in the config are relative to melonDS's own folder.</summary>
    private string Resolve(string path)
    {
        try
        {
            return Path.GetFullPath(Path.IsPathRooted(path) || ConfigDir is null ? path : Path.Combine(ConfigDir, path));
        }
        catch (Exception e) when (e is ArgumentException or NotSupportedException or PathTooLongException)
        {
            return path;
        }
    }

    /// <summary>
    /// Finds melonDS on this machine. With <paramref name="configDirOverride"/> only that folder is used (one that does not
    /// exist means no config). Returns null when there is neither a config nor an extra save folder.
    /// </summary>
    public static MelonDsInstall? Locate(string? configDirOverride = null, string? exeOverride = null, IReadOnlyList<string>? extraSaveDirs = null)
    {
        var exe = FindExecutable(exeOverride);
        var extra = (extraSaveDirs is { Count: > 0 } ? extraSaveDirs : SaveDirsFromEnvironment()).Where(Directory.Exists).ToList();
        var forced = configDirOverride ?? Environment.GetEnvironmentVariable(ConfigDirEnvVar);
        string? configDir;
        if (!string.IsNullOrEmpty(forced))
            configDir = Directory.Exists(forced) ? forced : null;
        else
            configDir = CandidateConfigDirs(exe).FirstOrDefault(HasConfig);

        if (configDir is null)
            return extra.Count == 0 ? null : new MelonDsInstall(null, null, exe, MelonDsConfig.Empty, extra);
        return FromConfigDir(configDir, exe, extra);
    }

    /// <summary>Builds an install description from a known config folder (also used by tests).</summary>
    public static MelonDsInstall FromConfigDir(string configDir, string? exe = null, IReadOnlyList<string>? extraSaveDirs = null)
    {
        configDir = Path.GetFullPath(configDir);
        var file = ConfigFileIn(configDir);
        var config = file is null ? MelonDsConfig.Empty : MelonDsConfig.Load(file);
        return new MelonDsInstall(configDir, file, exe, config, extraSaveDirs ?? []);
    }

    public static bool IsRunning()
    {
        try
        {
            return Process.GetProcesses().Any(p =>
            {
                try { return IsMelonDsProcessName(p.ProcessName); }
                catch { return false; }
            });
        }
        catch
        {
            return false;
        }
    }

    internal static bool IsMelonDsProcessName(string name) => name.Equals("melonDS", StringComparison.OrdinalIgnoreCase);

    private static string? ConfigFileIn(string dir) =>
        new[] { TomlName, LegacyIniName }.Select(n => Path.Combine(dir, n)).FirstOrDefault(File.Exists);

    private static bool HasConfig(string dir) => Directory.Exists(dir) && ConfigFileIn(dir) is not null;

    private static IReadOnlyList<string> SaveDirsFromEnvironment() =>
        Environment.GetEnvironmentVariable(SaveDirsEnvVar)?.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries) ?? [];

    private static IEnumerable<string> CandidateConfigDirs(string? exe)
    {
        if (exe is not null && Path.GetDirectoryName(exe) is { } exeDir)
        {
            yield return Path.Combine(exeDir, "portable"); // 1.0+ portable mode
            yield return exeDir;                           // 0.9.x kept melonDS.ini next to the executable
        }

        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        if (OperatingSystem.IsWindows())
        {
            yield return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "melonDS");
            yield break;
        }
        if (OperatingSystem.IsMacOS())
        {
            yield return Path.Combine(home, "Library", "Preferences", "melonDS");
            yield break;
        }
        var xdgConfig = Environment.GetEnvironmentVariable("XDG_CONFIG_HOME");
        if (!string.IsNullOrEmpty(xdgConfig))
            yield return Path.Combine(xdgConfig, "melonDS");
        yield return Path.Combine(home, ".config", "melonDS");
        yield return Path.Combine(home, ".var", "app", "net.kuribo64.melonDS", "config", "melonDS"); // Flatpak
    }

    private static string? FindExecutable(string? exeOverride)
    {
        var candidate = exeOverride ?? Environment.GetEnvironmentVariable(ExeEnvVar);
        if (!string.IsNullOrEmpty(candidate))
            return File.Exists(candidate) ? Path.GetFullPath(candidate) : null;
        var name = OperatingSystem.IsWindows() ? "melonDS.exe" : "melonDS";
        foreach (var dir in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries))
        {
            try
            {
                var path = Path.Combine(dir, name);
                if (File.Exists(path))
                    return path;
            }
            catch (ArgumentException)
            {
                // A malformed PATH entry.
            }
        }
        return null;
    }
}
