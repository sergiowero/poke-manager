using System.Text;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Json;
using PokeManager.Core.Azahar;
using PokeManager.Core.Emulators;
using PokeManager.Core.Localization;

namespace PokeManager.Core.Backups;

public static class BackupReason
{
    public const string Manual = "manual";
    public const string BeforeWrite = "before-write";
    public const string BeforeRestore = "before-restore";
    public const string BeforeTrade = "before-trade";
    public const string Imported = "imported";

    /// <summary>Only the backups taken by Poke Manager itself before a risky operation are automatic (and prunable).</summary>
    public static bool IsAutomatic(string reason) => reason is BeforeWrite or BeforeRestore or BeforeTrade;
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

/// <summary>
/// Copies a game's saves to and from the backups folder: for a 3DS title its whole save directory (and extra data),
/// for a melonDS game only its <c>.sav</c> file, since that folder also holds ROMs and other games' saves.
/// </summary>
public sealed class BackupService(AppPaths paths)
{
    private const string ManifestName = "manifest.json";
    private const string DataFolder = "data";
    private const string ExtDataFolder = "extdata";
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    /// <summary>Largest backup archive accepted for import.</summary>
    public const int MaxArchiveBytes = 64 * 1024 * 1024;

    /// <summary>Largest total size an imported archive may expand to (guards against zip bombs).</summary>
    public const long MaxExtractedBytes = 256L * 1024 * 1024;

    private readonly object _idLock = new();

    /// <summary>Total size an imported archive may expand to; defaults to <see cref="MaxExtractedBytes"/>.</summary>
    public long MaxExtractedLimit { get; init; } = MaxExtractedBytes;

    public string Root => paths.BackupsDir;

    public BackupManifest Create(GameEntry game, string reason = BackupReason.Manual, string? label = null)
    {
        if (!Directory.Exists(game.DataDir))
            throw new BackupException("backup.noDataDir", game.DataDir);
        if (IsSingleFile(game) && !File.Exists(game.SavePath))
            throw new BackupException("backup.noDataDir", game.SavePath);

        var (id, dir, created) = ClaimFolder(game.TitleId);
        try
        {
            if (IsSingleFile(game))
            {
                var data = Path.Combine(dir, DataFolder);
                Directory.CreateDirectory(data);
                File.Copy(game.SavePath, Path.Combine(data, Path.GetFileName(game.SavePath)));
            }
            else
            {
                CopyDirectory(game.DataDir, Path.Combine(dir, DataFolder));
            }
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
        if (IsSingleFile(target))
            ReplaceFile(GetSaveFilePath(id), target.SavePath);
        else
            ExtractTo(id, target.DataDir, target.ExtDataDir);
        return safety;
    }

    /// <summary>A game whose backup is its save file alone (melonDS) rather than its save directory (Azahar).</summary>
    public static bool IsSingleFile(GameEntry game) => game.Emulator == EmulatorIds.MelonDs;

    /// <summary>Puts a file in place of another in one step: written aside, then moved over it.</summary>
    private static void ReplaceFile(string source, string destination)
    {
        if (!File.Exists(source))
            throw new BackupException("backup.empty", source);
        var temp = destination + ".pkm-tmp";
        File.Copy(source, temp, overwrite: true);
        File.Move(temp, destination, overwrite: true);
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

    /// <summary>Writes a backup as a portable .zip (manifest.json, data/ and, if it has one, extdata/) to a stream.</summary>
    public void Export(string id, Stream output)
    {
        var manifest = Get(id);
        var dir = GetBackupDir(id);
        using var zip = new ZipArchive(output, ZipArchiveMode.Create, leaveOpen: true);
        AddFile(zip, Path.Combine(dir, ManifestName), ManifestName);
        AddFolder(zip, Path.Combine(dir, DataFolder), DataFolder);
        if (manifest.HasExtData)
            AddFolder(zip, Path.Combine(dir, ExtDataFolder), ExtDataFolder);
    }

    /// <summary>
    /// Registers a backup archive (see <see cref="Export"/>) as a new backup with reason <see cref="BackupReason.Imported"/>.
    /// Nothing is created unless the whole archive is valid. When <paramref name="titleId"/> is given the archive must be of that game.
    /// </summary>
    public BackupManifest Import(Stream archive, string? titleId, string? label, string? fileName = null)
    {
        ZipArchive zip;
        try
        {
            zip = new ZipArchive(archive, ZipArchiveMode.Read, leaveOpen: true);
        }
        catch (InvalidDataException)
        {
            throw new BackupException("backup.invalidFile");
        }

        using (zip)
        {
            try
            {
                return ImportArchive(zip, titleId, label, fileName);
            }
            catch (InvalidDataException)
            {
                throw new BackupException("backup.invalidFile");
            }
        }
    }

    private BackupManifest ImportArchive(ZipArchive zip, string? titleId, string? label, string? fileName)
    {
        var files = new Dictionary<string, ZipArchiveEntry>(StringComparer.Ordinal);
        var seen = new HashSet<string>(StringComparer.Ordinal);
        long total = 0;
        foreach (var entry in zip.Entries)
        {
            if (!IsSafeEntryName(entry.FullName))
                throw new BackupException("backup.invalidFile");
            if (entry.FullName.EndsWith('/'))
                continue;
            if (!seen.Add(CollisionKey(entry.FullName)) || !files.TryAdd(entry.FullName, entry))
                throw new BackupException("backup.invalidFile");
            total += entry.Length;
            if (total > MaxExtractedLimit)
                throw new BackupException("backup.badSize");
        }

        if (!files.TryGetValue(ManifestName, out var manifestEntry))
            throw new BackupException("backup.invalidFile");
        var original = ReadImportedManifest(manifestEntry);
        if (titleId is not null && !original.TitleId.Equals(titleId, StringComparison.OrdinalIgnoreCase))
            throw new BackupException("backup.wrongGame", original.GameName, original.TitleId, titleId);

        var relative = original.SaveFileRelativePath;
        if (!IsSafeRelativePath(relative) || !files.TryGetValue($"{DataFolder}/{relative.Replace('\\', '/')}", out var saveEntry))
            throw new BackupException("backup.invalidFile");
        if (!HashEntry(saveEntry).Equals(original.Sha256, StringComparison.OrdinalIgnoreCase))
            throw new BackupException("backup.corrupt");

        var chosenLabel = !string.IsNullOrWhiteSpace(label) ? label.Trim()
            : !string.IsNullOrWhiteSpace(fileName) ? FileStem(fileName) : null;
        var hasExt = original.HasExtData || files.Keys.Any(n => n.StartsWith(ExtDataFolder + "/", StringComparison.Ordinal));
        var payload = files.Values.Where(e => e.FullName.StartsWith(DataFolder + "/", StringComparison.Ordinal)
            || e.FullName.StartsWith(ExtDataFolder + "/", StringComparison.Ordinal)).ToList();

        var (id, dir, created) = ClaimFolder(original.TitleId);
        try
        {
            Directory.CreateDirectory(Path.Combine(dir, DataFolder));
            if (hasExt)
                Directory.CreateDirectory(Path.Combine(dir, ExtDataFolder));
            var budget = MaxExtractedLimit;
            foreach (var entry in payload)
                budget = ExtractEntry(entry, dir, budget);

            var manifest = original with
            {
                Id = id,
                CreatedUtc = created,
                Reason = BackupReason.Imported,
                Label = chosenLabel,
                HasExtData = hasExt,
            };
            File.WriteAllText(Path.Combine(dir, ManifestName), JsonSerializer.Serialize(manifest, Json));
            return manifest;
        }
        catch
        {
            TryDelete(dir);
            throw;
        }
    }

    private static BackupManifest ReadImportedManifest(ZipArchiveEntry entry)
    {
        BackupManifest? manifest;
        try
        {
            if (entry.Length > 1024 * 1024)
                throw new BackupException("backup.invalidFile");
            using var stream = entry.Open();
            manifest = JsonSerializer.Deserialize<BackupManifest>(stream, Json);
        }
        catch (JsonException)
        {
            throw new BackupException("backup.invalidFile");
        }

        if (manifest is null || !IsTitleId(manifest.TitleId)
            || string.IsNullOrWhiteSpace(manifest.SaveFileRelativePath) || string.IsNullOrWhiteSpace(manifest.Sha256))
            throw new BackupException("backup.invalidFile");
        return manifest with
        {
            GameName = manifest.GameName ?? "",
            Version = manifest.Version ?? "",
            TrainerName = manifest.TrainerName ?? "",
            PlayTime = manifest.PlayTime ?? "",
        };
    }

    private static bool IsTitleId(string? value) =>
        value is { Length: 16 } && value.All(Uri.IsHexDigit);

    /// <summary>
    /// Names that land on the same file on a case-insensitive filesystem (macOS, Windows) share a key:
    /// compared ignoring case and ignoring trailing dots and spaces, which Windows drops from each segment.
    /// Names are Unicode-normalized first: APFS and NTFS treat composed (NFC) and decomposed (NFD) forms as one name.
    /// </summary>
    private static string CollisionKey(string name) =>
        string.Join('/', name.Normalize(NormalizationForm.FormD).Split('/')
            .Select(s => s.TrimEnd('.', ' ').ToUpperInvariant()));

    /// <summary>An archive entry name that stays inside the archive: relative, forward slashes, no "." or ".." segments.</summary>
    private static bool IsSafeEntryName(string name)
    {
        if (name.Length == 0 || name.Contains('\\') || name.Contains(':') || name.Contains('\0') || name.StartsWith('/'))
            return false;
        var segments = name.EndsWith('/') ? name[..^1].Split('/') : name.Split('/');
        return segments.All(s => s.Length > 0 && s is not "." and not "..");
    }

    private static bool IsSafeRelativePath(string path)
    {
        var normalized = path.Replace('\\', '/');
        return !Path.IsPathRooted(path) && !normalized.StartsWith('/') && !normalized.Contains(':')
            && normalized.Split('/').All(s => s.Length > 0 && s is not "." and not "..");
    }

    private static string FileStem(string fileName)
    {
        var name = fileName.Replace('\\', '/');
        name = name[(name.LastIndexOf('/') + 1)..].Trim();
        return name.EndsWith(".zip", StringComparison.OrdinalIgnoreCase) ? name[..^4].Trim() : name;
    }

    private static string HashEntry(ZipArchiveEntry entry)
    {
        using var stream = entry.Open();
        return Convert.ToHexStringLower(SHA256.HashData(stream));
    }

    /// <summary>
    /// Copies one archive entry under <paramref name="dir"/>, refusing anything that would land outside it.
    /// The bytes actually written are counted, not the declared sizes (a crafted archive can lie about them, and
    /// stored or overlapping entries can yield more than they declare): an entry that yields more than it declared
    /// is too big, and the running <paramref name="budget"/> shared by all entries is the real expanded-size bound.
    /// Returns what is left of the budget.
    /// </summary>
    private static long ExtractEntry(ZipArchiveEntry entry, string dir, long budget)
    {
        var root = Path.GetFullPath(dir) + Path.DirectorySeparatorChar;
        var target = Path.GetFullPath(Path.Combine(dir, entry.FullName));
        if (!target.StartsWith(root, StringComparison.Ordinal))
            throw new BackupException("backup.invalidFile");
        Directory.CreateDirectory(Path.GetDirectoryName(target)!);

        using var input = entry.Open();
        using var output = File.Create(target);
        var buffer = new byte[81920];
        long written = 0;
        int read;
        while ((read = input.Read(buffer, 0, buffer.Length)) > 0)
        {
            written += read;
            if (written > entry.Length || read > budget)
                throw new BackupException("backup.badSize");
            budget -= read;
            output.Write(buffer, 0, read);
        }
        return budget;
    }

    private static void AddFile(ZipArchive zip, string path, string entryName)
    {
        var entry = zip.CreateEntry(entryName, CompressionLevel.Optimal);
        using var input = File.OpenRead(path);
        using var output = entry.Open();
        input.CopyTo(output);
    }

    private static void AddFolder(ZipArchive zip, string folder, string entryPrefix)
    {
        if (!Directory.Exists(folder))
            return;
        foreach (var file in Directory.GetFiles(folder, "*", SearchOption.AllDirectories).Order(StringComparer.Ordinal))
            AddFile(zip, file, $"{entryPrefix}/{Path.GetRelativePath(folder, file).Replace(Path.DirectorySeparatorChar, '/')}");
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

    /// <summary>
    /// Picks a free id and creates its folder in one step, so two backups taken in the same second
    /// (a Create and an Import, say) can never share a folder and one cannot delete the other on failure.
    /// </summary>
    private (string Id, string Dir, DateTime Created) ClaimFolder(string titleId)
    {
        lock (_idLock)
        {
            var created = DateTime.UtcNow;
            var stem = $"{titleId[^8..]}-{created:yyyyMMdd-HHmmss}";
            var id = stem;
            for (var i = 2; Directory.Exists(Path.Combine(Root, id)); i++)
                id = $"{stem}-{i}";
            var dir = Path.Combine(Root, id);
            Directory.CreateDirectory(dir);
            return (id, dir, created);
        }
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
