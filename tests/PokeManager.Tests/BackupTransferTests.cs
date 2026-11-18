using System.IO.Compression;
using System.Text;
using System.Text.Json;
using PKHeX.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Backups;

namespace PokeManager.Tests;

/// <summary>Exporting a backup to a portable .zip and importing it on another machine (another data folder).</summary>
public sealed class BackupTransferTests : IDisposable
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly FakeAzahar _source = new();
    private readonly FakeAzahar _other = new();

    public void Dispose()
    {
        _source.Dispose();
        _other.Dispose();
    }

    private static void AddExtData(FakeAzahar azahar, string titleId = FakeAzahar.UltraSunTitle)
    {
        var low = uint.Parse(titleId[8..], System.Globalization.NumberStyles.HexNumber) >> 8;
        var dir = Path.Combine(azahar.UserDir, "sdmc", "Nintendo 3DS", new string('0', 32), new string('0', 32),
            "extdata", "00000000", low.ToString("X8"));
        Directory.CreateDirectory(Path.Combine(dir, "sub"));
        File.WriteAllText(Path.Combine(dir, "ext.bin"), "extra data");
        File.WriteAllText(Path.Combine(dir, "sub", "deep.bin"), "deeper");
    }

    private GameEntry SourceGame(bool withExtData)
    {
        if (withExtData)
            AddExtData(_source);
        return _source.AddGame(GameVersion.US);
    }

    private static byte[] Export(BackupService backups, string id)
    {
        using var buffer = new MemoryStream();
        backups.Export(id, buffer);
        return buffer.ToArray();
    }

    private static byte[] Zip(IEnumerable<(string Name, byte[] Data)> entries, CompressionLevel level = CompressionLevel.Optimal)
    {
        using var buffer = new MemoryStream();
        using (var zip = new ZipArchive(buffer, ZipArchiveMode.Create, leaveOpen: true))
        {
            foreach (var (name, data) in entries)
            {
                using var stream = zip.CreateEntry(name, level).Open();
                stream.Write(data);
            }
        }
        return buffer.ToArray();
    }

    /// <summary>The entries of an archive, so a test can alter one and write it back.</summary>
    private static List<(string Name, byte[] Data)> Entries(byte[] archive)
    {
        using var zip = new ZipArchive(new MemoryStream(archive), ZipArchiveMode.Read);
        return [.. zip.Entries.Where(e => e.Name.Length > 0).Select(e =>
        {
            using var stream = e.Open();
            using var copy = new MemoryStream();
            stream.CopyTo(copy);
            return (e.FullName, copy.ToArray());
        })];
    }

    private static byte[] Manifest(BackupManifest manifest) => JsonSerializer.SerializeToUtf8Bytes(manifest, Json);

    private BackupService Machine(FakeAzahar azahar) => new(azahar.Paths);

    private static string[] Snapshot(BackupService backups) =>
        Directory.Exists(backups.Root)
            ? [.. Directory.GetFileSystemEntries(backups.Root, "*", SearchOption.AllDirectories).Order()]
            : [];

    private static string[] Contents(BackupService backups) =>
        [.. Snapshot(backups).Select(p => File.Exists(p) ? $"{p}:{Convert.ToHexString(File.ReadAllBytes(p))}" : p)];

    [Fact]
    public void Exporting_a_backup_gives_a_zip_with_the_manifest_data_and_extdata_identical_to_the_backup()
    {
        var game = SourceGame(withExtData: true);
        var backups = Machine(_source);
        var backup = backups.Create(game, BackupReason.Manual, "mi partida");
        var folder = Path.Combine(backups.Root, backup.Id);
        var before = Contents(backups);

        var entries = Entries(Export(backups, backup.Id)).ToDictionary(e => e.Name, e => e.Data);

        Assert.Equal(File.ReadAllBytes(Path.Combine(folder, "manifest.json")), entries["manifest.json"]);
        Assert.Equal(File.ReadAllBytes(Path.Combine(folder, "data", "00000001", "main")), entries["data/00000001/main"]);
        Assert.Equal("extra data"u8.ToArray(), entries["extdata/ext.bin"]);
        Assert.Equal("deeper"u8.ToArray(), entries["extdata/sub/deep.bin"]);
        Assert.Equal(
            Directory.GetFiles(folder, "*", SearchOption.AllDirectories).Length, entries.Count);
        Assert.Equal(before, Contents(backups));
    }

    [Fact]
    public void Exporting_a_backup_without_extdata_leaves_extdata_out()
    {
        var game = SourceGame(withExtData: false);
        var backups = Machine(_source);
        var backup = backups.Create(game);

        var names = Entries(Export(backups, backup.Id)).Select(e => e.Name).ToList();

        Assert.Contains("manifest.json", names);
        Assert.Contains("data/00000001/main", names);
        Assert.DoesNotContain(names, n => n.StartsWith("extdata"));
    }

    [Theory]
    [InlineData("no-existe", "backup.notFound")]
    [InlineData("../evil", "backup.invalidId")]
    public void Exporting_an_unknown_or_invalid_id_fails_with_a_localized_error(string id, string key)
    {
        var backups = Machine(_source);

        var error = Assert.Throws<BackupException>(() => backups.Export(id, new MemoryStream()));

        Assert.Equal(key, error.Key);
    }

    [Fact]
    public void Importing_on_another_machine_creates_a_new_imported_backup_with_the_chosen_label()
    {
        var game = SourceGame(withExtData: true);
        var sourceBackups = Machine(_source);
        var original = sourceBackups.Create(game, BackupReason.Manual, "original");
        var archive = Export(sourceBackups, original.Id);
        var otherBackups = Machine(_other);
        var before = DateTime.UtcNow;

        var imported = otherBackups.Import(new MemoryStream(archive), game.TitleId, "Partida de Juan", "juan.zip");

        Assert.Equal(BackupReason.Imported, imported.Reason);
        Assert.Equal("Partida de Juan", imported.Label);
        Assert.Equal(original.TitleId, imported.TitleId);
        Assert.Equal(original.GameName, imported.GameName);
        Assert.Equal(original.TrainerName, imported.TrainerName);
        Assert.Equal(original.PlayTime, imported.PlayTime);
        Assert.Equal(original.Sha256, imported.Sha256);
        Assert.True(imported.CreatedUtc >= before && imported.CreatedUtc <= DateTime.UtcNow);
        Assert.Equal(imported, otherBackups.Get(imported.Id));
        Assert.Equal([imported], otherBackups.List(game.TitleId));
        Assert.Equal(File.ReadAllBytes(sourceBackups.GetSaveFilePath(original.Id)), File.ReadAllBytes(otherBackups.GetSaveFilePath(imported.Id)));
        Assert.True(imported.HasExtData);
        Assert.Equal("deeper", File.ReadAllText(Path.Combine(otherBackups.Root, imported.Id, "extdata", "sub", "deep.bin")));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void An_empty_label_falls_back_to_the_file_name_without_the_zip_extension(string? label)
    {
        var game = SourceGame(withExtData: false);
        var archive = Export(Machine(_source), Machine(_source).Create(game).Id);

        var imported = Machine(_other).Import(new MemoryStream(archive), game.TitleId, label, "Partida de Juan.zip");

        Assert.Equal("Partida de Juan", imported.Label);
    }

    [Fact]
    public void An_imported_backup_restores_like_any_other_and_takes_a_before_restore_backup_first()
    {
        var game = SourceGame(withExtData: true);
        var sourceBackups = Machine(_source);
        var archive = Export(sourceBackups, sourceBackups.Create(game).Id);
        var originalSave = File.ReadAllBytes(game.SavePath);

        var otherGame = _other.AddGame(GameVersion.US, trainer: "Otro");
        AddExtData(_other);
        otherGame = SaveDiscovery.FindGames(_other.Install).Single();
        var otherBackups = Machine(_other);
        var imported = otherBackups.Import(new MemoryStream(archive), otherGame.TitleId, "importado", null);
        var differentSave = File.ReadAllBytes(otherGame.SavePath);
        Assert.NotEqual(originalSave, differentSave);

        var safety = otherBackups.Restore(imported.Id, otherGame);

        Assert.Equal(originalSave, File.ReadAllBytes(otherGame.SavePath));
        Assert.Equal("extra data", File.ReadAllText(Path.Combine(otherGame.ExtDataDir!, "ext.bin")));
        Assert.Equal(BackupReason.BeforeRestore, safety.Reason);
        Assert.Equal(differentSave, File.ReadAllBytes(otherBackups.GetSaveFilePath(safety.Id)));
    }

    [Fact]
    public void Importing_the_same_file_twice_makes_two_distinct_backups()
    {
        var game = SourceGame(withExtData: false);
        var archive = Export(Machine(_source), Machine(_source).Create(game).Id);
        var backups = Machine(_other);

        var first = backups.Import(new MemoryStream(archive), game.TitleId, "uno", null);
        var second = backups.Import(new MemoryStream(archive), game.TitleId, "dos", null);

        Assert.NotEqual(first.Id, second.Id);
        Assert.Equal(2, backups.List(game.TitleId).Count);
        Assert.Equal("uno", backups.Get(first.Id).Label);
        Assert.Equal("dos", backups.Get(second.Id).Label);
    }

    [Fact]
    public void Creating_and_importing_at_the_same_time_never_share_an_id_nor_lose_a_backup()
    {
        var game = SourceGame(withExtData: false);
        var archive = Export(Machine(_source), Machine(_source).Create(game).Id);
        var backups = Machine(_other);
        var target = _other.AddGame(GameVersion.US);

        var results = Enumerable.Range(0, 24).AsParallel().WithDegreeOfParallelism(8)
            .Select(i => i % 2 == 0
                ? backups.Create(target)
                : backups.Import(new MemoryStream(archive), game.TitleId, "x", null))
            .ToList();

        Assert.Equal(24, results.Select(r => r.Id).Distinct().Count());
        Assert.Equal(24, backups.List(game.TitleId).Count);
    }

    [Fact]
    public void Importing_never_overwrites_an_existing_backup_that_has_the_id_of_the_moment()
    {
        var game = SourceGame(withExtData: false);
        var archive = Export(Machine(_source), Machine(_source).Create(game).Id);
        var backups = Machine(_other);
        var imports = Enumerable.Range(0, 5).Select(_ => backups.Import(new MemoryStream(archive), game.TitleId, null, "x.zip")).ToList();

        Assert.Equal(5, imports.Select(i => i.Id).Distinct().Count());
        Assert.Equal(5, backups.List().Count);
    }

    public static TheoryData<string> BrokenArchives => new() { "not-a-zip", "no-manifest", "bad-manifest", "no-save", "no-title", "empty-zip" };

    [Theory]
    [MemberData(nameof(BrokenArchives))]
    public void A_file_that_is_not_a_valid_backup_is_rejected_and_the_backups_folder_is_unchanged(string kind)
    {
        var game = SourceGame(withExtData: false);
        var good = Export(Machine(_source), Machine(_source).Create(game).Id);
        var entries = Entries(good);
        var manifest = JsonSerializer.Deserialize<BackupManifest>(entries.Single(e => e.Name == "manifest.json").Data, Json)!;
        var archive = kind switch
        {
            "not-a-zip" => Encoding.UTF8.GetBytes("esto no es un zip"),
            "no-manifest" => Zip(entries.Where(e => e.Name != "manifest.json")),
            "bad-manifest" => Zip(entries.Select(e => e.Name == "manifest.json" ? (e.Name, "{ no es json"u8.ToArray()) : e)),
            "no-save" => Zip(entries.Where(e => e.Name == "manifest.json")),
            "no-title" => Zip(entries.Select(e => e.Name == "manifest.json" ? (e.Name, Manifest(manifest with { TitleId = "../../x" })) : e)),
            _ => Zip([]),
        };
        var backups = Machine(_other);
        Directory.CreateDirectory(backups.Root);
        var before = Snapshot(backups);

        var error = Assert.Throws<BackupException>(() => backups.Import(new MemoryStream(archive), game.TitleId, "x", null));

        Assert.Equal("backup.invalidFile", error.Key);
        Assert.Equal(before, Snapshot(backups));
    }

    [Fact]
    public void A_save_file_that_does_not_match_the_manifest_hash_is_rejected_as_corrupt()
    {
        var game = SourceGame(withExtData: false);
        var entries = Entries(Export(Machine(_source), Machine(_source).Create(game).Id));
        var tampered = entries.Select(e => e.Name == "data/00000001/main" ? (e.Name, [.. e.Data[..^1], (byte)(e.Data[^1] ^ 0xFF)]) : e);
        var backups = Machine(_other);
        Directory.CreateDirectory(backups.Root);
        var before = Snapshot(backups);

        var error = Assert.Throws<BackupException>(() => backups.Import(new MemoryStream(Zip(tampered)), game.TitleId, "x", null));

        Assert.Equal("backup.corrupt", error.Key);
        Assert.Equal(before, Snapshot(backups));
    }

    [Theory]
    [InlineData("data/00000001/MAIN")]
    [InlineData("DATA/00000001/main")]
    [InlineData("data/00000001/main.")]
    [InlineData("data/00000001/main ")]
    public void Two_entries_that_differ_only_by_case_or_trailing_dots_are_rejected_so_the_checked_save_cannot_be_overwritten(string twin)
    {
        var game = SourceGame(withExtData: false);
        var entries = Entries(Export(Machine(_source), Machine(_source).Create(game).Id));
        var archive = Zip([.. entries, (twin, "other save"u8.ToArray())]);
        var backups = Machine(_other);
        Directory.CreateDirectory(backups.Root);
        var before = Snapshot(backups);

        var error = Assert.Throws<BackupException>(() => backups.Import(new MemoryStream(archive), game.TitleId, "x", null));

        Assert.Equal("backup.invalidFile", error.Key);
        Assert.Equal(before, Snapshot(backups));
    }

    [Fact]
    public void Names_that_differ_only_by_unicode_normalization_are_rejected_so_the_checked_save_cannot_be_overwritten()
    {
        var game = SourceGame(withExtData: false);
        var original = Machine(_source).Create(game);
        var entries = Entries(Export(Machine(_source), original.Id));
        var save = entries.Single(e => e.Name == "data/00000001/main").Data;
        var composed = "00000001/caf\u00e9";
        var decomposed = "00000001/cafe\u0301";
        var manifest = original with { SaveFileRelativePath = composed };
        var archive = Zip([
            ("manifest.json", Manifest(manifest)),
            ($"data/{composed}", save),
            ($"data/{decomposed}", "other save"u8.ToArray()),
        ]);
        var backups = Machine(_other);
        Directory.CreateDirectory(backups.Root);
        var before = Snapshot(backups);

        var error = Assert.Throws<BackupException>(() => backups.Import(new MemoryStream(archive), game.TitleId, "x", null));

        Assert.Equal("backup.invalidFile", error.Key);
        Assert.Equal(before, Snapshot(backups));
    }

    [Fact]
    public void An_archive_that_expands_beyond_the_limit_is_rejected_by_its_declared_size_and_creates_nothing()
    {
        var game = SourceGame(withExtData: false);
        var archive = Export(Machine(_source), Machine(_source).Create(game).Id);
        var backups = new BackupService(_other.Paths) { MaxExtractedLimit = 16 };
        Directory.CreateDirectory(backups.Root);
        var before = Snapshot(backups);

        var error = Assert.Throws<BackupException>(() => backups.Import(new MemoryStream(archive), game.TitleId, "x", null));

        Assert.Equal("backup.badSize", error.Key);
        Assert.Equal(before, Snapshot(backups));
    }

    /// <summary>Rewrites the uncompressed size the central directory declares for one entry, leaving its real data alone.</summary>
    private static void DeclareLength(byte[] archive, string name, uint declared)
    {
        var key = Encoding.UTF8.GetBytes(name);
        for (var i = 0; i + 46 + key.Length <= archive.Length; i++)
        {
            if (BitConverter.ToUInt32(archive, i) != 0x02014b50 || !archive.AsSpan(i + 46, key.Length).SequenceEqual(key))
                continue;
            BitConverter.GetBytes(declared).CopyTo(archive, i + 24);
            return;
        }
        throw new InvalidOperationException($"{name} not in the central directory");
    }

    [Fact]
    public void An_entry_that_holds_more_than_it_declares_is_rejected_and_creates_nothing()
    {
        var game = SourceGame(withExtData: false);
        var original = Machine(_source).Create(game);
        var save = Entries(Export(Machine(_source), original.Id)).Single(e => e.Name == "data/00000001/main").Data;
        var archive = Zip([
            ("manifest.json", Manifest(original with { HasExtData = true })),
            ("data/00000001/main", save),
            ("extdata/big.bin", new byte[64 * 1024]),
        ], CompressionLevel.NoCompression);
        DeclareLength(archive, "extdata/big.bin", 8);
        var backups = new BackupService(_other.Paths) { MaxExtractedLimit = save.Length + 1024 };
        Directory.CreateDirectory(backups.Root);
        var before = Snapshot(backups);

        var error = Assert.Throws<BackupException>(() => backups.Import(new MemoryStream(archive), game.TitleId, "x", null));

        Assert.Equal("backup.badSize", error.Key);
        Assert.Equal(before, Snapshot(backups));
    }

    [Theory]
    [InlineData("data/../../escape.txt")]
    [InlineData("/etc/escape.txt")]
    [InlineData("extdata/../../escape.txt")]
    [InlineData("data\\..\\escape.txt")]
    [InlineData("C:/escape.txt")]
    public void An_entry_with_an_absolute_or_parent_path_is_rejected_and_nothing_is_written(string entryName)
    {
        var game = SourceGame(withExtData: false);
        var entries = Entries(Export(Machine(_source), Machine(_source).Create(game).Id));
        var archive = Zip([.. entries, (entryName, "pwned"u8.ToArray())]);
        var backups = Machine(_other);
        Directory.CreateDirectory(backups.Root);
        var before = Snapshot(backups);

        var error = Assert.Throws<BackupException>(() => backups.Import(new MemoryStream(archive), game.TitleId, "x", null));

        Assert.Equal("backup.invalidFile", error.Key);
        Assert.Equal(before, Snapshot(backups));
        Assert.False(File.Exists(Path.Combine(_other.Root, "escape.txt")));
        Assert.False(File.Exists(Path.Combine(Path.GetDirectoryName(backups.Root)!, "escape.txt")));
    }

    [Theory]
    [InlineData("../main")]
    [InlineData("/main")]
    [InlineData("..")]
    public void A_manifest_whose_save_path_leaves_data_is_rejected(string relative)
    {
        var game = SourceGame(withExtData: false);
        var entries = Entries(Export(Machine(_source), Machine(_source).Create(game).Id));
        var manifest = JsonSerializer.Deserialize<BackupManifest>(entries.Single(e => e.Name == "manifest.json").Data, Json)!;
        var archive = Zip([
            .. entries.Where(e => e.Name != "manifest.json"),
            ("manifest.json", Manifest(manifest with { SaveFileRelativePath = relative })),
            ("main", entries.Single(e => e.Name == "data/00000001/main").Data),
        ]);
        var backups = Machine(_other);
        Directory.CreateDirectory(backups.Root);
        var before = Snapshot(backups);

        var error = Assert.Throws<BackupException>(() => backups.Import(new MemoryStream(archive), game.TitleId, "x", null));

        Assert.Equal("backup.invalidFile", error.Key);
        Assert.Equal(before, Snapshot(backups));
    }

    [Fact]
    public void A_backup_of_another_game_is_rejected_and_the_list_does_not_change()
    {
        var game = SourceGame(withExtData: false);
        var archive = Export(Machine(_source), Machine(_source).Create(game).Id);
        var backups = Machine(_other);
        Directory.CreateDirectory(backups.Root);
        var before = Snapshot(backups);

        var error = Assert.Throws<BackupException>(() => backups.Import(new MemoryStream(archive), "0004000000055d00", "x", null));

        Assert.Equal("backup.wrongGame", error.Key);
        Assert.Empty(backups.List());
        Assert.Equal(before, Snapshot(backups));
    }

    [Fact]
    public void Pruning_never_removes_imported_or_manual_backups()
    {
        var game = SourceGame(withExtData: false);
        var archive = Export(Machine(_source), Machine(_source).Create(game).Id);
        var backups = Machine(_other);
        var imported = backups.Import(new MemoryStream(archive), game.TitleId, "importado", null);
        var otherGame = _other.AddGame(GameVersion.US);
        var manual = backups.Create(otherGame, BackupReason.Manual);
        for (var i = 0; i < 4; i++)
            backups.Create(otherGame, BackupReason.BeforeWrite);

        var removed = backups.PruneAutomatic(game.TitleId, keep: 1);

        Assert.Equal(3, removed.Count);
        Assert.All(removed, r => Assert.True(BackupReason.IsAutomatic(r.Reason)));
        var left = backups.List(game.TitleId).Select(m => m.Id).ToList();
        Assert.Contains(imported.Id, left);
        Assert.Contains(manual.Id, left);
        Assert.Equal(3, left.Count);
    }

    [Theory]
    [InlineData(BackupReason.BeforeWrite, true)]
    [InlineData(BackupReason.BeforeRestore, true)]
    [InlineData(BackupReason.BeforeTrade, true)]
    [InlineData(BackupReason.Manual, false)]
    [InlineData(BackupReason.Imported, false)]
    public void Only_the_before_reasons_are_automatic(string reason, bool automatic) =>
        Assert.Equal(automatic, BackupReason.IsAutomatic(reason));

    [Theory]
    [InlineData("backup.invalidFile")]
    [InlineData("backup.corrupt")]
    [InlineData("backup.badSize")]
    public void The_new_server_texts_exist_in_spanish_and_english(string key)
    {
        var (es, en) = PokeManager.Core.Localization.Texts.Raw(key);

        Assert.False(string.IsNullOrWhiteSpace(es));
        Assert.False(string.IsNullOrWhiteSpace(en));
        Assert.NotEqual(es, en);
    }
}
