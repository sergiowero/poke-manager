using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.DependencyInjection;
using PKHeX.Core;
using PokeManager.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Backups;
using PokeManager.Core.Emulators;
using PokeManager.Core.Localization;
using PokeManager.Core.MelonDs;
using PokeManager.Core.Pokedex;
using PokeManager.Core.Saves;
using PokeManager.Server;

namespace PokeManager.Tests;

/// <summary>A throwaway melonDS config folder and ROM folder with generated Gen 5 saves.</summary>
public sealed class FakeMelonDs : IDisposable
{
    public string Root { get; } = Path.Combine(Path.GetTempPath(), "poke-manager-tests", Guid.NewGuid().ToString("N"));
    public string ConfigDir => Path.Combine(Root, "melonDS");
    public string RomDir => Path.Combine(Root, "roms");
    public AppPaths Paths { get; }

    public FakeMelonDs()
    {
        Directory.CreateDirectory(ConfigDir);
        Directory.CreateDirectory(RomDir);
        var rom = Path.Combine(RomDir, "Pokemon - White Version 2.nds").Replace(@"\", @"\\");
        File.WriteAllText(Path.Combine(ConfigDir, MelonDsInstall.TomlName), $$"""
            LastROMFolder = "{{RomDir.Replace(@"\", @"\\")}}"
            RecentROM = [ "{{rom}}" ]

            [Instance0]
            SaveFilePath = ""
            """);
        Paths = new AppPaths(Path.Combine(Root, "app-data"));
    }

    public MelonDsInstall Install => MelonDsInstall.FromConfigDir(ConfigDir);

    public string AddSave(GameVersion version, string name = "Pokemon - White Version 2", string trainer = "Tester")
    {
        var path = Path.Combine(RomDir, name + ".sav");
        File.WriteAllBytes(path, BlankSaveFile.Get(version, trainer, LanguageID.Spanish).Write(BinaryExportSetting.None).ToArray());
        return path;
    }

    public GameEntry AddGame(GameVersion version = GameVersion.W2, string name = "Pokemon - White Version 2") =>
        MelonDsSaveDiscovery.TryReadSave(AddSave(version, name)) ?? throw new InvalidOperationException("The save was not discovered.");

    public void Dispose()
    {
        try { Directory.Delete(Root, recursive: true); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }
}

public sealed class MelonDsTests : IDisposable
{
    private const ushort Pikachu = 25;
    private const ushort Snivy = 495;
    private readonly FakeMelonDs _melon = new();

    public void Dispose() => _melon.Dispose();

    [Fact]
    public void El_toml_de_melonDS_da_la_carpeta_de_partidas_las_roms_recientes_y_la_ultima_carpeta()
    {
        var config = MelonDsConfig.ParseToml("""
            # comment
            LastROMFolder = "C:\\Juegos\\DS"
            RecentROM = [
                "C:\\Juegos\\DS\\Pokemon B2.nds", # first
                'D:\Otros\W2.zip',
            ]
            Other = 3

            [Instance0]
            SaveFilePath = "D:\\Saves"
            [Instance1]
            SaveFilePath = "E:\\Ignored"
            """);

        Assert.Equal(@"C:\Juegos\DS", config.LastRomFolder);
        Assert.Equal([@"C:\Juegos\DS\Pokemon B2.nds", @"D:\Otros\W2.zip"], config.RecentRoms);
        Assert.Equal(@"D:\Saves", config.SaveFilePath);
    }

    [Fact]
    public void El_ini_antiguo_de_melonDS_tambien_se_entiende()
    {
        var config = MelonDsConfig.ParseIni("SaveFilePath=\nLastROMFolder=/home/a/roms\nRecentROM_0=/home/a/roms/b2.nds\nRecentROM_1=\n");

        Assert.Null(config.SaveFilePath);
        Assert.Equal("/home/a/roms", config.LastRomFolder);
        Assert.Equal(["/home/a/roms/b2.nds"], config.RecentRoms);
    }

    [Fact]
    public void Con_SaveFilePath_solo_se_busca_en_esa_carpeta()
    {
        var saves = Path.Combine(_melon.Root, "saves");
        Directory.CreateDirectory(saves);
        File.WriteAllText(Path.Combine(_melon.ConfigDir, MelonDsInstall.TomlName),
            $"LastROMFolder = \"{_melon.RomDir.Replace(@"\", @"\\")}\"\n[Instance0]\nSaveFilePath = \"{saves.Replace(@"\", @"\\")}\"\n");

        Assert.Equal([Path.GetFullPath(saves)], _melon.Install.SaveDirs);
    }

    [Fact]
    public void Una_carpeta_de_config_forzada_que_no_existe_desactiva_melonDS_salvo_que_haya_carpetas_extra()
    {
        var missing = Path.Combine(_melon.Root, "missing");
        Assert.Null(MelonDsInstall.Locate(missing));

        var install = MelonDsInstall.Locate(missing, extraSaveDirs: [_melon.RomDir]);
        Assert.NotNull(install);
        Assert.Null(install.ConfigFile);
        Assert.Equal([Path.GetFullPath(_melon.RomDir)], install.SaveDirs);
    }

    [Fact]
    public void Encuentra_las_partidas_de_Gen5_ignora_otras_instancias_y_archivos_que_no_son_de_Pokemon()
    {
        var w2 = _melon.AddSave(GameVersion.W2);
        File.Copy(w2, w2 + ".2"); // the save of a second melonDS instance
        File.WriteAllBytes(Path.Combine(_melon.RomDir, "Other game.sav"), new byte[0x80000]);
        File.WriteAllBytes(Path.Combine(_melon.RomDir, "Pokemon - Black Version 2.sav"), Enumerable.Repeat((byte)0xFF, 0x80000).ToArray());

        var games = MelonDsSaveDiscovery.FindGames(_melon.Install, "es");

        Assert.Equal(2, games.Count);
        var game = Assert.Single(games, g => g.Valid);
        Assert.Equal(EmulatorIds.MelonDs, game.Emulator);
        Assert.Equal("W2", game.Version);
        Assert.Equal(5, game.Generation);
        Assert.Equal("Tester", game.TrainerName);
        Assert.Equal(Path.GetFullPath(w2), game.SavePath);
        Assert.Equal(16, game.Id.Length);
        Assert.Equal(game.Id, game.TitleId);
        Assert.Equal(MelonDsSaveDiscovery.GameId(w2), game.Id);

        var unsaved = Assert.Single(games, g => !g.Valid);
        Assert.Equal(SaveDiscovery.UnsavedProblem("es"), unsaved.Problem);
    }

    [Fact]
    public void El_catalogo_junta_Azahar_y_melonDS_y_mira_el_proceso_del_emulador_de_cada_partida()
    {
        using var azahar = new FakeAzahar();
        var us = azahar.AddGame(GameVersion.US);
        var w2 = _melon.AddGame();
        var catalog = new EmulatorCatalog(new EmulatorOptions
        {
            AzaharUserDir = azahar.UserDir,
            AzaharRunning = () => false,
            MelonDsConfigDir = _melon.ConfigDir,
            MelonDsRunning = () => true,
        });

        var games = catalog.FindGames("es");

        Assert.Equal([us.Id, w2.Id], games.Select(g => g.Id));
        Assert.Equal(w2.Id, catalog.FindGame("W2", "es")!.Id);
        Assert.Equal(us.Id, catalog.FindGame("US", "es")!.Id);
        Assert.True(catalog.IsRunning(w2));
        Assert.False(catalog.IsRunning(us));
        Assert.True(catalog.IsRunning());
    }

    [Fact]
    public void El_backup_de_melonDS_copia_solo_el_sav_y_restaurar_solo_lo_reemplaza_a_el()
    {
        var game = _melon.AddGame();
        var rom = Path.Combine(_melon.RomDir, "Pokemon - White Version 2.nds");
        File.WriteAllText(rom, "rom");
        var backups = new BackupService(_melon.Paths);
        var original = File.ReadAllBytes(game.SavePath);

        var manifest = backups.Create(game);
        Assert.Equal(Path.GetFileName(game.SavePath), manifest.SaveFileRelativePath);
        Assert.Equal(original, File.ReadAllBytes(backups.GetSaveFilePath(manifest.Id)));
        Assert.Single(Directory.GetFiles(Path.Combine(backups.Root, manifest.Id, "data")));

        File.WriteAllBytes(game.SavePath, new byte[original.Length]);
        var safety = backups.Restore(manifest.Id, game);

        Assert.Equal(original, File.ReadAllBytes(game.SavePath));
        Assert.Equal("rom", File.ReadAllText(rom));
        Assert.Equal(BackupReason.BeforeRestore, safety.Reason);
        Assert.Equal(new byte[original.Length], File.ReadAllBytes(backups.GetSaveFilePath(safety.Id)));
        Assert.DoesNotContain(Directory.GetFiles(_melon.RomDir), f => f.EndsWith(".pkm-tmp"));
    }

    [Fact]
    public void El_backup_de_melonDS_se_exporta_e_importa()
    {
        var game = _melon.AddGame();
        var backups = new BackupService(_melon.Paths);
        var manifest = backups.Create(game);
        using var zip = new MemoryStream();
        backups.Export(manifest.Id, zip);
        zip.Position = 0;

        var imported = backups.Import(zip, game.TitleId, "copia");

        Assert.Equal(game.TitleId, imported.TitleId);
        Assert.Equal(File.ReadAllBytes(game.SavePath), File.ReadAllBytes(backups.GetSaveFilePath(imported.Id)));
    }

    [Fact]
    public void Equipo_cajas_mochila_y_entrenador_de_Blanco_2_se_editan_y_se_guardan()
    {
        var game = _melon.AddGame();
        var session = SaveSession.Open(game, "es");

        var info = session.GetInfo();
        Assert.Equal("W2", info.Version);
        Assert.Equal(24, info.BoxCount);
        Assert.Equal("black-2-white-2", info.DittobaseGame);

        session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = Snivy, Level = 12 });
        session.Move(SlotRef.InBox(0, 0), SlotRef.InParty(0));
        session.Clone(SlotRef.InParty(0), SlotRef.InBox(1, 5));
        var pouch = session.GetInventory().First(p => p.Type == nameof(InventoryType.Medicine));
        var potion = pouch.LegalItems.First().Id;
        session.SetPouch(pouch.Type, [new ItemCount(potion, 7)]);
        session.UpdateTrainer(new TrainerEdit { Money = 12345 });

        var backup = session.WriteToDisk(new BackupService(_melon.Paths), emulatorRunning: () => false);
        Assert.NotNull(backup);

        var reopened = SaveSession.Open(MelonDsSaveDiscovery.TryReadSave(game.SavePath)!, "es");
        Assert.Equal(Snivy, reopened.GetParty()[0].Species);
        Assert.Equal(12, reopened.GetParty()[0].Level);
        Assert.Equal(Snivy, reopened.GetPokemon(SlotRef.InBox(1, 5)).Summary.Species);
        Assert.Contains(reopened.GetInventory().First(p => p.Type == pouch.Type).Items, i => i.Item == potion && i.Count == 7);
        Assert.Equal(12345L, reopened.GetTrainer().Money);
    }

    [Fact]
    public void Guardar_una_partida_de_melonDS_con_melonDS_abierto_se_rechaza_con_su_mensaje()
    {
        var session = SaveSession.Open(_melon.AddGame(), "es");
        session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = Pikachu });

        var error = Assert.Throws<SaveSessionException>(() => session.WriteToDisk(null, emulatorRunning: () => true));

        Assert.Equal("write.melonDsOpen", error.Key);
        Assert.Contains("melonDS", error.Localize("es"));
    }

    [Fact]
    public void Los_movimientos_de_Gen5_salen_de_Blanco_2_con_95_MT_y_las_MO_aparte()
    {
        var session = SaveSession.Open(_melon.AddGame(), "en");
        session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = Pikachu });

        var learnset = session.GetPokemon(SlotRef.InBox(0, 0)).Learnset;

        Assert.Contains(learnset.LevelUp, m => m.Name.StartsWith("Thunder Shock"));
        Assert.All(learnset.Machines, m => Assert.True(m.Kind == "TM" ? m.Number is >= 1 and <= 95 : m.Number is >= 1 and <= 6));
        Assert.Contains(learnset.Machines, m => m is { Kind: "TM", Number: 24 } && m.Name.StartsWith("Thunderbolt"));
        Assert.Contains(learnset.Machines, m => m is { Kind: "HM", Number: 4 } && m.Name.StartsWith("Strength"));
    }

    [Fact]
    public void La_Pokedex_de_Blanco_2_se_ordena_por_Teselia_y_sabe_como_conseguir_cada_especie()
    {
        var session = SaveSession.Open(_melon.AddGame(), "en");

        var dex = session.GetPokedex();

        Assert.Equal("updated-unova", dex.MainDex);
        Assert.Equal(Snivy, dex.Entries.First(e => e.RegionalNumber == 1).Species);
        Assert.DoesNotContain(dex.Entries, e => e.Species > 649);
        var snivy = session.GetPokedexDetail(Snivy)!;
        Assert.Contains(snivy.Numbers, n => n.Dex == "updated-unova" && n.Number == 1);
        Assert.Contains(snivy.Obtain, o => o.Kind == ObtainKinds.Gift);
        Assert.Equal(GameVersion.B2, ObtainFinder.Counterpart(GameVersion.W2));
        Assert.Equal(GameVersion.W, ObtainFinder.Counterpart(GameVersion.B));
    }

    [Fact]
    public void Dittobase_tiene_secciones_de_Negro_Blanco_y_Negro2_Blanco2()
    {
        Assert.Equal("black-white", DittobaseLinks.GetGameSegment(GameVersion.B));
        Assert.Equal("black-2-white-2", DittobaseLinks.GetGameSegment(GameVersion.W2));
    }
}

public sealed class MelonDsApiTests : IAsyncLifetime
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly FakeMelonDs _melon = new();
    private WebApplication _app = null!;
    private HttpClient _http = null!;
    private bool _melonRunning;
    private string _game = "";

    public async Task InitializeAsync()
    {
        _game = _melon.AddGame().Id;
        _app = ServerApp.Build(new ServerOptions
        {
            Port = 0,
            AzaharUserDir = Path.Combine(_melon.Root, "no-azahar"),
            MelonDsConfigDir = _melon.ConfigDir,
            MelonDsRunning = () => _melonRunning,
            AzaharRunning = () => false,
            Paths = _melon.Paths,
            Language = "es",
        });
        await _app.StartAsync();
        var address = _app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.First();
        _http = new HttpClient { BaseAddress = new Uri(address) };
    }

    public async Task DisposeAsync()
    {
        _http.Dispose();
        await _app.StopAsync();
        await _app.DisposeAsync();
        _melon.Dispose();
    }

    [Fact]
    public async Task Sin_Azahar_la_API_lista_abre_y_guarda_la_partida_de_melonDS()
    {
        var status = (await _http.GetFromJsonAsync<StatusDto>("/api/status", Json))!;
        Assert.False(status.AzaharFound);
        Assert.True(status.MelonDsFound);
        Assert.Equal(Path.Combine(Path.GetFullPath(_melon.ConfigDir), MelonDsInstall.TomlName), status.MelonDsConfigFile);

        var games = (await _http.GetFromJsonAsync<List<GameDto>>("/api/games", Json))!;
        var game = Assert.Single(games);
        Assert.Equal(EmulatorIds.MelonDs, game.Game.Emulator);

        (await _http.PostAsJsonAsync("/api/saves/open", new OpenRequest(_game))).EnsureSuccessStatusCode();
        var party = await _http.GetStringAsync($"/api/saves/{_game}/party");
        Assert.NotNull(party);

        _melonRunning = true;
        var refused = await _http.PostAsJsonAsync($"/api/saves/{_game}/write", new WriteRequest());
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        Assert.Contains("melonDS", await refused.Content.ReadAsStringAsync());

        _melonRunning = false;
        var written = await _http.PostAsJsonAsync($"/api/saves/{_game}/write", new WriteRequest());
        written.EnsureSuccessStatusCode();
        var response = (await written.Content.ReadFromJsonAsync<WriteResponse>(Json))!;
        Assert.NotNull(response.Backup);
        Assert.Equal(_game, response.Backup!.TitleId);
    }

    [Fact]
    public async Task Restaurar_con_melonDS_abierto_se_rechaza_con_su_mensaje()
    {
        var backup = (await (await _http.PostAsJsonAsync("/api/backups", new CreateBackupRequest(_game, null)))
            .Content.ReadFromJsonAsync<BackupManifest>(Json))!;
        _melonRunning = true;

        var refused = await _http.PostAsJsonAsync($"/api/backups/{backup.Id}/restore", new RestoreRequest());

        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        Assert.Contains(Texts.Get("backup.melonDsOpenRestore", "es"), await refused.Content.ReadAsStringAsync());
    }
}
