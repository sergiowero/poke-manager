using System.Buffers.Binary;
using PKHeX.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Backups;
using PokeManager.Core.Saves;
using PokeManager.Core.Trade;

namespace PokeManager.Tests;

public sealed class BackupTests : IDisposable
{
    private readonly FakeAzahar _azahar = new();

    public void Dispose() => _azahar.Dispose();

    [Fact]
    public void Restore_brings_back_the_exact_bytes_and_keeps_the_overwritten_state()
    {
        var game = _azahar.AddGame(GameVersion.US);
        var backups = new BackupService(_azahar.Paths);
        var original = File.ReadAllBytes(game.SavePath);
        var backup = backups.Create(game, BackupReason.Manual, "antes de editar");

        var session = SaveSession.Open(game);
        session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = 25 });
        session.WriteToDisk(backups: null, force: true);
        var edited = File.ReadAllBytes(game.SavePath);
        Assert.NotEqual(original, edited);

        var safety = backups.Restore(backup.Id, game);

        Assert.Equal(original, File.ReadAllBytes(game.SavePath));
        Assert.Equal(BackupReason.BeforeRestore, safety.Reason);
        Assert.Equal(edited, File.ReadAllBytes(backups.GetSaveFilePath(safety.Id)));
        Assert.Equal("antes de editar", backups.Get(backup.Id).Label);
        Assert.Equal(2, backups.List(game.TitleId).Count);
    }

    [Fact]
    public void Writing_a_session_takes_an_automatic_backup_first()
    {
        var game = _azahar.AddGame(GameVersion.US);
        var backups = new BackupService(_azahar.Paths);
        var original = File.ReadAllBytes(game.SavePath);
        var session = SaveSession.Open(game);
        session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = 25 });

        var backup = session.WriteToDisk(backups, force: true);

        Assert.NotNull(backup);
        Assert.Equal(BackupReason.BeforeWrite, backup.Reason);
        Assert.Equal(original, File.ReadAllBytes(backups.GetSaveFilePath(backup.Id)));
        Assert.False(File.Exists(game.SavePath + ".pkm-tmp"));
    }

    [Fact]
    public void Write_refuses_when_the_file_changed_on_disk_unless_forced()
    {
        var game = _azahar.AddGame(GameVersion.US);
        var session = SaveSession.Open(game);
        session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = 25 });
        var other = SaveSession.Open(game);
        other.UpdateTrainer(new TrainerEdit { Money = 999 });
        other.WriteToDisk(backups: null, force: true);

        Assert.True(session.HasChangedOnDisk());
        // "force" also skips the running-emulator check, so only the unforced path is asserted on its message.
        var error = Assert.Throws<SaveSessionException>(() => session.WriteToDisk(backups: null));
        Assert.True(error.Message.Contains("cambió en disco") || error.Message.Contains("Azahar está abierto"));
    }

    [Fact]
    public void Restore_refuses_a_backup_of_another_game()
    {
        var sun = _azahar.AddGame(GameVersion.US);
        var x = _azahar.AddGame(GameVersion.X, "0004000000055d00");
        var backups = new BackupService(_azahar.Paths);
        var backup = backups.Create(x);

        Assert.Throws<BackupException>(() => backups.Restore(backup.Id, sun));
    }

    [Fact]
    public void Prune_removes_only_old_automatic_backups()
    {
        var game = _azahar.AddGame(GameVersion.US);
        var backups = new BackupService(_azahar.Paths);
        var manual = backups.Create(game, BackupReason.Manual);
        for (var i = 0; i < 4; i++)
            backups.Create(game, BackupReason.BeforeWrite);

        var removed = backups.PruneAutomatic(game.TitleId, keep: 1);

        Assert.Equal(3, removed.Count);
        var left = backups.List(game.TitleId);
        Assert.Equal(2, left.Count);
        Assert.Contains(left, m => m.Id == manual.Id);
    }

    [Theory]
    [InlineData("../evil")]
    [InlineData("")]
    [InlineData("no-existe")]
    public void Unknown_or_unsafe_backup_ids_are_rejected(string id)
    {
        var backups = new BackupService(_azahar.Paths);

        Assert.Throws<BackupException>(() => backups.Get(id));
    }
}

public sealed class TradeTests : IDisposable
{
    private readonly FakeAzahar _azahar = new();

    public void Dispose() => _azahar.Dispose();

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Disposable_profile_is_an_isolated_copy_of_the_main_save(bool windowsLayout)
    {
        var game = _azahar.AddGame(GameVersion.US);
        var main = _azahar.Install;
        var mainConfigBefore = File.ReadAllText(main.ConfigFile);
        var launcher = new TradeLauncher(_azahar.Paths, new BackupService(_azahar.Paths));

        var profile = launcher.PrepareProfile(main, game, new TradeSource(TradeSourceKind.Main), port: 25000, windowsLayout);

        var clone = Path.Combine(profile.DataDir, "00000001", "main");
        Assert.Equal(File.ReadAllBytes(game.SavePath), File.ReadAllBytes(clone));
        Assert.StartsWith(profile.InstanceDir, profile.UserDir);
        Assert.DoesNotContain(_azahar.UserDir, profile.UserDir);
        Assert.True(File.Exists(Path.Combine(profile.UserDir, "sysdata", "seed.bin")));
        Assert.Equal(mainConfigBefore, File.ReadAllText(main.ConfigFile));

        var ini = QtIni.Load(profile.ConfigFile);
        Assert.Equal("127.0.0.1", ini.Get("UI", @"Multiplayer\ip"));
        Assert.Equal("25000", ini.Get("UI", @"Multiplayer\port"));
        Assert.Equal("false", ini.Get("UI", @"Multiplayer\port\default"));
        Assert.Equal("false", ini.Get("Data%20Storage", "use_custom_storage"));
        Assert.Equal(windowsLayout, profile.Environment.Count == 0);

        // The copy is a real, editable save of its own.
        var copy = SaveSession.Open(clone);
        copy.UpdateTrainer(new TrainerEdit { Money = 5 });
        copy.WriteToDisk(backups: null, force: true);
        Assert.NotEqual(File.ReadAllBytes(game.SavePath), File.ReadAllBytes(clone));

        launcher.Cleanup(profile);
        Assert.False(Directory.Exists(profile.InstanceDir));
        Assert.True(File.Exists(game.SavePath));
    }

    [Fact]
    public void Empty_source_starts_without_a_save_and_backup_source_uses_the_backup()
    {
        var game = _azahar.AddGame(GameVersion.US);
        var backups = new BackupService(_azahar.Paths);
        var backup = backups.Create(game);
        var session = SaveSession.Open(game);
        session.UpdateTrainer(new TrainerEdit { Money = 77 });
        session.WriteToDisk(backups: null, force: true);
        var launcher = new TradeLauncher(_azahar.Paths, backups);

        var empty = launcher.PrepareProfile(_azahar.Install, game, TradeSource.Parse("empty"), windowsLayout: false);
        Assert.False(Directory.Exists(empty.DataDir));
        launcher.Cleanup(empty);

        var fromBackup = launcher.PrepareProfile(_azahar.Install, game, TradeSource.Parse($"backup:{backup.Id}"), windowsLayout: false);
        Assert.Equal(
            File.ReadAllBytes(backups.GetSaveFilePath(backup.Id)),
            File.ReadAllBytes(Path.Combine(fromBackup.DataDir, "00000001", "main")));
        launcher.Cleanup(fromBackup);
    }

    [Fact]
    public void Installed_game_content_is_shared_and_survives_cleanup()
    {
        var game = _azahar.AddGame(GameVersion.US);
        var content = Path.Combine(game.TitleDir, "content");
        Directory.CreateDirectory(content);
        File.WriteAllText(Path.Combine(content, "00000000.app"), "game data");
        var launcher = new TradeLauncher(_azahar.Paths, new BackupService(_azahar.Paths));

        var profile = launcher.PrepareProfile(_azahar.Install, game, new TradeSource(TradeSourceKind.Main), windowsLayout: false);
        var shared = Path.Combine(Path.GetDirectoryName(profile.DataDir)!, "content", "00000000.app");
        Assert.Equal("game data", File.ReadAllText(shared));

        launcher.Cleanup(profile);

        Assert.Equal("game data", File.ReadAllText(Path.Combine(content, "00000000.app")));
    }

    [Fact]
    public void Main_instance_gets_connection_details_and_keeps_its_other_settings()
    {
        var main = _azahar.Install;

        TradeLauncher.ConfigureMainInstance(main, 25001);

        var updated = QtIni.Load(main.ConfigFile);
        Assert.Equal("127.0.0.1", updated.Get("UI", @"Multiplayer\ip"));
        Assert.Equal("25001", updated.Get("UI", @"Multiplayer\port"));
        Assert.Null(updated.Get("UI", @"Multiplayer\nickname"));
        Assert.Equal(_azahar.GamesDir, updated.Get("UI", @"Paths\gamedirs\2\path"));
    }

    [Theory]
    [InlineData(null, TradeSourceKind.Main, null)]
    [InlineData("main", TradeSourceKind.Main, null)]
    [InlineData("EMPTY", TradeSourceKind.Empty, null)]
    [InlineData("backup:001b5000-20261114-101500", TradeSourceKind.Backup, "001b5000-20261114-101500")]
    public void Trade_source_is_parsed(string? text, TradeSourceKind kind, string? backupId)
    {
        Assert.Equal(new TradeSource(kind, backupId), TradeSource.Parse(text));
    }

    [Theory]
    [InlineData("backup:")]
    [InlineData("otro")]
    public void Invalid_trade_source_is_rejected(string text)
    {
        Assert.Throws<TradeException>(() => TradeSource.Parse(text));
    }

    [Fact]
    public void Console_id_is_replaced_in_every_block()
    {
        // Three entries: two 8-byte blocks stored at an offset, one 4-byte block stored inline.
        var config = new byte[0x100];
        BinaryPrimitives.WriteUInt16LittleEndian(config, 3);
        WriteEntry(config, 0, 0x00090001, 0x80, 8);
        WriteEntry(config, 1, 0x00090000, 0x88, 8);
        WriteEntry(config, 2, 0x00090002, 0x11223344, 4);
        BinaryPrimitives.WriteUInt64LittleEndian(config.AsSpan(0x80), 0x1111111111111111);
        BinaryPrimitives.WriteUInt64LittleEndian(config.AsSpan(0x88), 0x1111111111111111);
        byte[] newId = [1, 2, 3, 4, 5, 6, 7, 8];

        Assert.True(ConsoleIdPatcher.TryPatch(config, newId));

        Assert.Equal(BinaryPrimitives.ReadUInt64LittleEndian(newId), ConsoleIdPatcher.ReadConsoleId(config));
        Assert.Equal(newId, config[0x88..0x90]);
        Assert.Equal(newId[4..], config[(4 + 2 * 12 + 4)..(4 + 2 * 12 + 8)]);
        Assert.False(ConsoleIdPatcher.TryPatch(new byte[64], newId));

        static void WriteEntry(byte[] data, int index, uint id, uint offsetOrValue, ushort size)
        {
            var entry = data.AsSpan(4 + index * 12);
            BinaryPrimitives.WriteUInt32LittleEndian(entry, id);
            BinaryPrimitives.WriteUInt32LittleEndian(entry[4..], offsetOrValue);
            BinaryPrimitives.WriteUInt16LittleEndian(entry[8..], size);
        }
    }

    [Fact]
    public void Rom_is_found_by_the_title_id_in_its_header()
    {
        var rom = Path.Combine(_azahar.GamesDir, "Pokemon Hack.3ds");
        var header = new byte[0x200];
        "NCSD"u8.CopyTo(header.AsSpan(0x100));
        BinaryPrimitives.WriteUInt64LittleEndian(header.AsSpan(0x108), 0x00040000001B5000);
        File.WriteAllBytes(rom, header);
        File.WriteAllBytes(Path.Combine(_azahar.GamesDir, "notes.txt"), header);

        Assert.Equal(rom, RomFinder.Find(_azahar.Install, FakeAzahar.UltraSunTitle));
        Assert.Null(RomFinder.Find(_azahar.Install, "0004000000055d00"));
    }
}

public sealed class LinkAndConfigTests
{
    [Theory]
    [InlineData(25, 0, "pikachu")]
    [InlineData(122, 0, "mr-mime")]
    [InlineData(29, 0, "nidoran-f")]
    [InlineData(32, 0, "nidoran-m")]
    [InlineData(83, 0, "farfetchd")]
    [InlineData(250, 0, "ho-oh")]
    [InlineData(474, 0, "porygon-z")]
    [InlineData(669, 0, "flabebe")]
    [InlineData(772, 0, "type-null")]
    [InlineData(785, 0, "tapu-koko")]
    [InlineData(782, 0, "jangmo-o")]
    [InlineData(37, 1, "vulpix-alola")]
    [InlineData(6, 1, "charizard-mega-x")]
    [InlineData(201, 5, "unown")] // forms without their own page fall back to the species page
    public void Dittobase_pokemon_slugs(ushort species, byte form, string slug)
    {
        Assert.Equal(slug, DittobaseLinks.PokemonSlug(species, form, EntityContext.Gen7));
    }

    [Fact]
    public void Dittobase_links_use_the_game_section_or_the_general_pages()
    {
        Assert.Equal("https://www.dittobase.com/ultra-sun-ultra-moon/items/poke-ball", DittobaseLinks.Item(GameVersion.UM, 4));
        Assert.Equal("https://www.dittobase.com/x-y/abilities/blaze", DittobaseLinks.Ability(GameVersion.X, 66));
        Assert.Equal("https://www.dittobase.com/sun-moon/moves/thunder-punch", DittobaseLinks.Move(GameVersion.SN, 9));
        Assert.Equal("https://www.dittobase.com/pokedex/pikachu", DittobaseLinks.Pokemon(GameVersion.E, 25, 0, EntityContext.Gen3));
    }

    [Theory]
    [InlineData(25, 0, false, false, "pikachu")]
    [InlineData(25, 0, true, false, "shiny/pikachu")]
    [InlineData(122, 0, false, false, "mrmime")]
    [InlineData(772, 0, false, false, "typenull")]
    [InlineData(6, 1, false, false, "charizard-megax")]
    [InlineData(25, 0, true, true, "egg")]
    [InlineData(0, 0, false, false, "unknown")]
    public void Pokemon_sprite_keys(ushort species, byte form, bool shiny, bool egg, string key)
    {
        Assert.Equal(key, SpriteSources.PokemonKey(species, form, shiny, egg, EntityContext.Gen7));
    }

    [Theory]
    [InlineData(1, "master-ball")]
    [InlineData(234, "leftovers")]
    [InlineData(328, "tm-normal")] // TM01
    [InlineData(776, "normalium-z--bag")]
    [InlineData(0, "unknown")]
    public void Item_sprite_keys(int item, string key)
    {
        Assert.Equal(key, SpriteSources.ItemKey(item));
    }

    [Fact]
    public void Ini_reads_escaped_paths_and_keeps_unrelated_lines_when_writing()
    {
        var ini = QtIni.Parse("""
            [Data%20Storage]
            use_custom_storage=true
            sdmc_directory=C:\\Users\\me\\AppData\\Roaming/Azahar/sdmc/

            [UI]
            Multiplayer\port\default=true
            Multiplayer\port=24872
            other=keep me
            """);

        Assert.True(ini.GetBool("Data%20Storage", "use_custom_storage"));
        Assert.Equal(@"C:\Users\me\AppData\Roaming/Azahar/sdmc/", ini.Get("Data%20Storage", "sdmc_directory"));
        Assert.Null(ini.Get("UI", "missing"));

        ini.Set("UI", @"Multiplayer\port", "25000");
        ini.Set("UI", @"Multiplayer\nickname", "Yo");
        ini.Set("Nueva", "clave", @"C:\ruta");

        var text = ini.ToString();
        Assert.Contains(@"Multiplayer\port\default=false", text);
        Assert.Contains(@"Multiplayer\port=25000", text);
        Assert.Contains("other=keep me", text);
        var reparsed = QtIni.Parse(text);
        Assert.Equal("Yo", reparsed.Get("UI", @"Multiplayer\nickname"));
        Assert.Equal(@"C:\ruta", reparsed.Get("Nueva", "clave"));
        Assert.True(reparsed.GetBool("Data%20Storage", "use_custom_storage"));
    }

    [Fact]
    public void Custom_storage_directories_from_the_config_are_respected()
    {
        using var azahar = new FakeAzahar();
        var custom = Path.Combine(azahar.Root, "custom-sd");
        var ini = QtIni.Load(azahar.Install.ConfigFile);
        ini.Set("Data%20Storage", "use_custom_storage", "true");
        ini.Set("Data%20Storage", "sdmc_directory", custom);
        ini.Save(azahar.Install.ConfigFile);

        var install = azahar.Install;

        Assert.Equal(Path.GetFullPath(custom), install.SdmcDir);
        Assert.Equal([azahar.GamesDir], install.GameDirs);
    }
}
