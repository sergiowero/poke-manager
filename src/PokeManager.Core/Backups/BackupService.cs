using System.Security.Cryptography;
using System.Text.Json;
using PokeManager.Core.Azahar;
using PokeManager.Core.Localization;

namespace PokeManager.Core.Backups;

public static class BackupReason
{
    public const string Manual = "manual";
    public const string BeforeWrite = "before-write";
    public const string BeforeRestore = "before-restore";
    public const string BeforeTrade = "before-trade";

    public static bool IsAutomatic(string reason) => reason != Manual;
}

public sealed record BackupManifest(
    string Id,
    string TitleId,
    string GameName,
    string Version,
    string TrainerName,
    string PlayTime,
    DateTime CreatedUtc,
    string Reason,
    string? Label,
    string SaveFileRelativePath,
    string Sha256,
    bool HasExtData);

public sealed class BackupException : LocalizedException
{
    public BackupException(string key, params object?[] args) : base(key, Texts.DefaultLanguage, args) { }

    public BackupException(string key, string language, object?[] args) : base(key, language, args) { }
}

/// <summary>Copies a title's whole save directory (and extra data) to and from the backups folder.</summary>
public sealed class BackupService(AppPaths paths)
{
    private const string ManifestName = "manifest.json";
    private const string DataFolder = "data";
    private const string ExtDataFolder = "extdata";
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    public string Root => paths.BackupsDir;

    public BackupManifest Create(GameEntry game, string reason = BackupReason.Manual, string? label = null)
    {
        if (!Directory.Exists(game.DataDir))
            throw new BackupException("backup.noDataDir", game.DataDir);

        var created = DateTime.UtcNow;
        var id = NextId(game.TitleId, created);
        var dir = Path.Combine(Root, id);
        Directory.CreateDirectory(dir);
        try
        {
            CopyDirectory(game.DataDir, Path.Combine(dir, DataFolder));
            var hasExt = game.ExtDataDir is not null && Directory.Exists(game.ExtDataDir);
            if (hasExt)
                CopyDirectory(game.ExtDataDir!, Path.Combine(dir, ExtDataFolder));

            var manifest = new BackupManifest(
                id, game.TitleId, game.GameName, game.Version, game.TrainerName, game.PlayTime,
                created, reason, string.IsNullOrWhiteSpace(label) ? null : label.Trim(),
                Path.GetRelativePath(game.DataDir, game.SavePath),
                HashFile(game.SavePath), hasExt);
            File.WriteAllText(Path.Combine(dir, ManifestName), JsonSerializer.Serialize(manifest, Json));
            return manifest;
        }
        catch
        {
            TryDelete(dir);
            throw;
        }
    }

    public IReadOnlyList<BackupManifest> List(string? titleId = null)
    {
        if (!Directory.Exists(Root))
            return [];
        var result = new List<BackupManifest>();
        foreach (var dir in Directory.GetDirectories(Root))
        {
            var manifest = ReadManifest(dir);
            if (manifest is null)
                continue;
            if (titleId is null || manifest.TitleId.Equals(titleId, StringComparison.OrdinalIgnoreCase))
                result.Add(manifest);
        }
        return [.. result.OrderByDescending(m => m.CreatedUtc).ThenByDescending(m => m.Id, StringComparer.Ordinal)];
    }

    public BackupManifest Get(string id) =>
        ReadManifest(GetBackupDir(id)) ?? throw new BackupException("backup.notFound", id);

    /// <summary>Path of the save file stored inside a backup.</summary>
    public string GetSaveFilePath(string id)
    {
        var manifest = Get(id);
        return Path.Combine(GetBackupDir(id), DataFolder, manifest.SaveFileRelativePath);
    }

    /// <summary>
    /// Puts a backup back in place. The current state is backed up first so a restore can itself be undone.
    /// </summary>
    public BackupManifest Restore(string id, GameEntry target)
    {
        var manifest = Get(id);
        if (!manifest.TitleId.Equals(target.TitleId, StringComparison.OrdinalIgnoreCase))
            throw new BackupException("backup.wrongGame", manifest.GameName, manifest.TitleId, target.TitleId);

        var safety = Create(target, BackupReason.BeforeRestore, $"antes de restaurar {id}");
        ExtractTo(id, target.DataDir, target.ExtDataDir);
        return safety;
    }

    /// <summary>Copies a backup's contents into an arbitrary save directory, replacing what is there.</summary>
    public void ExtractTo(string id, string dataDir, string? extDataDir = null)
    {
        var dir = GetBackupDir(id);
        var source = Path.Combine(dir, DataFolder);
        if (!Directory.Exists(source))
            throw new BackupException("backup.empty", id);

        ReplaceDirectory(source, dataDir);
        var ext = Path.Combine(dir, ExtDataFolder);
        if (extDataDir is not null && Directory.Exists(ext))
            ReplaceDirectory(ext, extDataDir);
    }

    public void Delete(string id) => Directory.Delete(GetBackupDir(id), recursive: true);

    /// <summary>Removes the oldest automatic backups of a title, keeping the newest ones. Manual backups are never pruned.</summary>
    public IReadOnlyList<BackupManifest> PruneAutomatic(string? titleId = null, int keep = 20)
    {
        var removed = new List<BackupManifest>();
        foreach (var group in List(titleId).Where(m => BackupReason.IsAutomatic(m.Reason)).GroupBy(m => m.TitleId))
        {
            foreach (var old in group.Skip(Math.Max(keep, 0)))
            {
                Delete(old.Id);
                removed.Add(old);
            }
        }
        return removed;
    }

    private string GetBackupDir(string id)
    {
        if (string.IsNullOrWhiteSpace(id) || id.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || id.Contains(".."))
            throw new BackupException("backup.invalidId", id);
        var dir = Path.Combine(Root, id);
        if (!Directory.Exists(dir))
            throw new BackupException("backup.notFound", id);
        return dir;
    }

    private string NextId(string titleId, DateTime created)
    {
        var stem = $"{titleId[^8..]}-{created:yyyyMMdd-HHmmss}";
        var id = stem;
        for (var i = 2; Directory.Exists(Path.Combine(Root, id)); i++)
            id = $"{stem}-{i}";
        return id;
    }

    private static BackupManifest? ReadManifest(string dir)
    {
        var file = Path.Combine(dir, ManifestName);
        if (!File.Exists(file))
            return null;
        try
        {
            return JsonSerializer.Deserialize<BackupManifest>(File.ReadAllText(file), Json);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    public static string HashFile(string path)
    {
        using var stream = File.OpenRead(path);
        return Convert.ToHexStringLower(SHA256.HashData(stream));
    }

    private static void ReplaceDirectory(string source, string destination)
    {
        if (Directory.Exists(destination))
            Directory.Delete(destination, recursive: true);
        CopyDirectory(source, destination);
    }

    public static void CopyDirectory(string source, string destination)
    {
        Directory.CreateDirectory(destination);
        foreach (var dir in Directory.GetDirectories(source, "*", SearchOption.AllDirectories))
            Directory.CreateDirectory(Path.Combine(destination, Path.GetRelativePath(source, dir)));
        foreach (var file in Directory.GetFiles(source, "*", SearchOption.AllDirectories))
            File.Copy(file, Path.Combine(destination, Path.GetRelativePath(source, file)), overwrite: true);
    }

    private static void TryDelete(string dir)
    {
        try { Directory.Delete(dir, recursive: true); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }
}
