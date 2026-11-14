namespace PokeManager.Core;

/// <summary>Where Poke Manager keeps its own data (backups, sprite cache, trade profiles).</summary>
public sealed class AppPaths
{
    public const string DataDirEnvVar = "POKE_MANAGER_DATA";

    public string DataDir { get; }
    public string BackupsDir => Path.Combine(DataDir, "backups");
    public string SpritesDir => Path.Combine(DataDir, "sprites");
    public string InstancesDir => Path.Combine(DataDir, "instances");

    public AppPaths(string? dataDir = null)
    {
        DataDir = dataDir
            ?? Environment.GetEnvironmentVariable(DataDirEnvVar)
            ?? Path.Combine(GetDefaultRoot(), "poke-manager");
        Directory.CreateDirectory(DataDir);
    }

    private static string GetDefaultRoot()
    {
        if (OperatingSystem.IsWindows())
            return Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        if (OperatingSystem.IsMacOS())
            return Path.Combine(home, "Library", "Application Support");
        var xdg = Environment.GetEnvironmentVariable("XDG_DATA_HOME");
        return string.IsNullOrEmpty(xdg) ? Path.Combine(home, ".local", "share") : xdg;
    }
}
