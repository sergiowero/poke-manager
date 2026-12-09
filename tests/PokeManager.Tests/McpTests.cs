using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.DependencyInjection;
using ModelContextProtocol.Client;
using ModelContextProtocol.Protocol;
using PKHeX.Core;
using PokeManager.Core.Backups;
using PokeManager.Core.Localization;
using PokeManager.Core.Saves;
using PokeManager.Server;

namespace PokeManager.Tests;

/// <summary>The MCP endpoint of <c>serve</c>, driven by a real MCP client over streamable HTTP.</summary>
public sealed class McpTests : IAsyncLifetime
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly FakeAzahar _azahar = new();
    private WebApplication _app = null!;
    private HttpClient _http = null!;
    private McpClient _mcp = null!;
    private string _game = "";
    private bool _azaharRunning;

    public async Task InitializeAsync()
    {
        _game = _azahar.AddGame(GameVersion.US).Id;
        _app = ServerApp.Build(new ServerOptions
        {
            Port = 0,
            AzaharUserDir = _azahar.UserDir,
            Paths = _azahar.Paths,
            AzaharRunning = () => _azaharRunning,
        });
        await _app.StartAsync();
        var address = _app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.First();
        _http = new HttpClient { BaseAddress = new Uri(address) };
        _mcp = await McpClient.CreateAsync(new HttpClientTransport(new HttpClientTransportOptions
        {
            Endpoint = new Uri(address + "/mcp"),
            TransportMode = HttpTransportMode.StreamableHttp,
        }));
    }

    public async Task DisposeAsync()
    {
        await _mcp.DisposeAsync();
        _http.Dispose();
        await _app.StopAsync();
        await _app.DisposeAsync();
        _azahar.Dispose();
    }

    // ----- Helpers ----------------------------------------------------------------------------

    private async Task<CallToolResult> Call(string tool, object? args = null)
    {
        var arguments = args is null
            ? new Dictionary<string, object?>()
            : JsonSerializer.SerializeToElement(args, Json).EnumerateObject().ToDictionary(p => p.Name, p => (object?)p.Value);
        return await _mcp.CallToolAsync(tool, arguments);
    }

    private static string TextOf(CallToolResult result) =>
        string.Concat(result.Content.OfType<TextContentBlock>().Select(c => c.Text));

    private async Task<JsonNode?> CallOk(string tool, object? args = null)
    {
        var result = await Call(tool, args);
        Assert.True(result.IsError != true, $"{tool} failed: {TextOf(result)}");
        return JsonNode.Parse(TextOf(result));
    }

    private async Task<string> CallError(string tool, object? args = null)
    {
        var result = await Call(tool, args);
        Assert.True(result.IsError, $"{tool} should have failed but returned: {TextOf(result)}");
        return TextOf(result);
    }

    private async Task<JsonNode?> ApiJson(string url) => JsonNode.Parse(await _http.GetStringAsync(url));

    private Task OpenGame() => CallOk("open_game", new { gameId = _game });

    private async Task PutPokemon(SlotRef loc, int species, int level = 30)
    {
        var url = $"/api/saves/{_game}/slots/{loc.Kind}/{loc.Box}/{loc.Slot}";
        (await _http.PutAsJsonAsync(url, new PokemonEdit { Species = species, Level = level }, Json)).EnsureSuccessStatusCode();
    }

    private object Slot(int box, int slot, string kind = "box") => new { gameId = _game, kind, box, slot };

    private object Pair(int fromBox, int fromSlot, int toBox, int toSlot) => new
    {
        gameId = _game,
        fromKind = "box", fromBox, fromSlot,
        toKind = "box", toBox, toSlot,
    };

    private async Task<int> SpeciesAt(int box, int slot) =>
        (await ApiJson($"/api/saves/{_game}/boxes/{box}"))!["slots"]![slot]!["species"]!.GetValue<int>();

    private async Task<bool> SessionDirty() =>
        (await ApiJson($"/api/saves/{_game}"))!["dirty"]!.GetValue<bool>();

    private byte[] SaveOnDisk() => File.ReadAllBytes(_azahar.SavePath(_game));

    // ----- AC-1 -------------------------------------------------------------------------------

    [Fact]
    public async Task An_mcp_client_lists_the_tools_for_games_boxes_party_slots_builds_backups_save_and_status()
    {
        var tools = (await _mcp.ListToolsAsync()).Select(t => t.Name).ToHashSet();

        string[] expected =
        [
            "list_games", "open_game", "azahar_status",
            "list_boxes", "get_box", "get_party", "get_pokemon",
            "move_pokemon", "clone_pokemon", "delete_pokemon", "export_pokemon", "import_pokemon",
            "get_recommended_build", "equip_recommended_build",
            "create_backup", "list_backups", "export_backup", "import_backup", "restore_backup", "delete_backup",
            "save_game", "discard_changes",
        ];
        Assert.All(expected, name => Assert.Contains(name, tools));
    }

    [Fact]
    public async Task The_mcp_endpoint_rejects_requests_from_another_origin_like_the_api()
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/mcp")
        {
            Content = new StringContent("""{"jsonrpc":"2.0","id":1,"method":"tools/list"}""", System.Text.Encoding.UTF8, "application/json"),
        };
        request.Headers.Add("Origin", "https://evil.example");
        request.Headers.Add("Accept", "application/json, text/event-stream");

        var response = await _http.SendAsync(request);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    // ----- AC-2, AC-3-------------------------------------------------------------------------

    [Fact]
    public async Task Listing_games_returns_id_title_open_and_dirty_flags_and_backup_count()
    {
        var games = (await CallOk("list_games"))!.AsArray();

        var game = Assert.Single(games)!;
        Assert.Equal(_game, game["game"]!["id"]!.GetValue<string>());
        Assert.False(string.IsNullOrEmpty(game["game"]!["gameName"]!.GetValue<string>()));
        Assert.False(game["open"]!.GetValue<bool>());
        Assert.False(game["dirty"]!.GetValue<bool>());
        Assert.Equal(0, game["backups"]!.GetValue<int>());
    }

    [Fact]
    public async Task Opening_a_game_creates_a_session_shared_with_the_web_api_and_reuses_it()
    {
        var opened = await CallOk("open_game", new { gameId = _game });
        Assert.Equal(_game, opened!["id"]!.GetValue<string>());

        var info = await _http.GetAsync($"/api/saves/{_game}");
        Assert.Equal(HttpStatusCode.OK, info.StatusCode);

        await PutPokemon(SlotRef.InBox(0, 0), 25);
        var reopened = await CallOk("open_game", new { gameId = _game });
        Assert.True(reopened!["info"]!["dirty"]!.GetValue<bool>()); // reused: the unsaved change is still there

        var listed = (await CallOk("list_games"))!.AsArray().Single()!;
        Assert.True(listed["open"]!.GetValue<bool>());
        Assert.True(listed["dirty"]!.GetValue<bool>());
    }

    // ----- AC-4 -------------------------------------------------------------------------------

    [Fact]
    public async Task Boxes_one_box_and_the_party_match_the_api()
    {
        await OpenGame();
        await PutPokemon(SlotRef.InBox(2, 4), 725);

        Assert.True(JsonNode.DeepEquals(await ApiJson($"/api/saves/{_game}/boxes"), await CallOk("list_boxes", new { gameId = _game })));
        Assert.True(JsonNode.DeepEquals(await ApiJson($"/api/saves/{_game}/boxes/2"), await CallOk("get_box", new { gameId = _game, box = 2 })));
        Assert.True(JsonNode.DeepEquals(await ApiJson($"/api/saves/{_game}/party"), await CallOk("get_party", new { gameId = _game })));

        var pokemon = await CallOk("get_pokemon", Slot(2, 4));
        Assert.Equal(725, pokemon!["summary"]!["species"]!.GetValue<int>());
    }

    // ----- AC-5 to AC-8, AC-23 ----------------------------------------------------------------

    [Fact]
    public async Task Moving_to_an_empty_slot_leaves_the_origin_empty_and_the_session_dirty()
    {
        await OpenGame();
        await PutPokemon(SlotRef.InBox(0, 0), 25);
        (await CallOk("save_game", new { gameId = _game, force = true }))!.ToString();
        Assert.False(await SessionDirty());

        await CallOk("move_pokemon", Pair(0, 0, 1, 5));

        Assert.Equal(25, await SpeciesAt(1, 5));
        Assert.Equal(0, await SpeciesAt(0, 0));
        Assert.True(await SessionDirty());
    }

    [Fact]
    public async Task Moving_between_two_occupied_slots_swaps_the_pokemon()
    {
        await OpenGame();
        await PutPokemon(SlotRef.InBox(0, 0), 25);
        await PutPokemon(SlotRef.InBox(0, 1), 4);

        await CallOk("move_pokemon", Pair(0, 0, 0, 1));

        Assert.Equal(4, await SpeciesAt(0, 0));
        Assert.Equal(25, await SpeciesAt(0, 1));
    }

    [Fact]
    public async Task Cloning_to_an_empty_slot_leaves_two_equal_pokemon()
    {
        await OpenGame();
        await PutPokemon(SlotRef.InBox(0, 0), 25, level: 42);

        await CallOk("clone_pokemon", Pair(0, 0, 3, 3));

        var original = await CallOk("get_pokemon", Slot(0, 0));
        var clone = await CallOk("get_pokemon", Slot(3, 3));
        Assert.Equal(original!["pid"]!.GetValue<string>(), clone!["pid"]!.GetValue<string>());
        Assert.Equal(original["summary"]!["level"]!.GetValue<int>(), clone["summary"]!["level"]!.GetValue<int>());
        Assert.Equal(25, clone["summary"]!["species"]!.GetValue<int>());
    }

    [Fact]
    public async Task Deleting_an_occupied_slot_empties_it()
    {
        await OpenGame();
        await PutPokemon(SlotRef.InBox(0, 7), 25);

        await CallOk("delete_pokemon", Slot(0, 7));

        Assert.Equal(0, await SpeciesAt(0, 7));
    }

    [Fact]
    public async Task A_move_made_through_mcp_is_seen_by_the_web_session_without_reopening()
    {
        (await _http.PostAsJsonAsync("/api/saves/open", new OpenRequest(_game))).EnsureSuccessStatusCode();
        await PutPokemon(SlotRef.InBox(0, 0), 133);

        await CallOk("move_pokemon", Pair(0, 0, 5, 9));

        Assert.Equal(133, await SpeciesAt(5, 9));
        Assert.Equal(0, await SpeciesAt(0, 0));
    }

    // ----- AC-9, AC-10 ------------------------------------------------------------------------

    [Fact]
    public async Task An_exported_pokemon_imported_into_an_empty_slot_is_equivalent()
    {
        await OpenGame();
        await PutPokemon(SlotRef.InBox(0, 0), 6, level: 55);

        var exported = await CallOk("export_pokemon", Slot(0, 0));
        Assert.EndsWith(".pk7", exported!["fileName"]!.GetValue<string>());
        await CallOk("import_pokemon", new { gameId = _game, kind = "box", box = 4, slot = 2, dataBase64 = exported["dataBase64"]!.GetValue<string>() });

        var original = await CallOk("get_pokemon", Slot(0, 0));
        var imported = await CallOk("get_pokemon", Slot(4, 2));
        Assert.Equal(original!["pid"]!.GetValue<string>(), imported!["pid"]!.GetValue<string>());
        Assert.Equal(6, imported["summary"]!["species"]!.GetValue<int>());
        Assert.Equal(55, imported["summary"]!["level"]!.GetValue<int>());
        Assert.Equal(original["nature"]!.GetValue<int>(), imported["nature"]!.GetValue<int>());
    }

    [Fact]
    public async Task Corrupt_or_oversized_import_data_fails_with_the_import_error_and_leaves_the_slot_unchanged()
    {
        await OpenGame();
        var import = (string data) => CallError("import_pokemon", new { gameId = _game, kind = "box", box = 0, slot = 0, dataBase64 = data });

        Assert.Equal(Texts.Get("import.badSize", "es"), await import(Convert.ToBase64String(new byte[5000])));
        Assert.Equal(Texts.Get("import.badSize", "es"), await import(""));
        Assert.Equal(Texts.Get("import.invalidFile", "es"), await import("this is not base64!"));

        Assert.Equal(0, await SpeciesAt(0, 0));
        Assert.False(await SessionDirty());
    }

    // ----- AC-11, AC-12 -----------------------------------------------------------------------

    [Fact]
    public async Task The_build_of_a_pokemon_and_of_a_species_equals_the_pokedex_recommendation()
    {
        await OpenGame();
        await PutPokemon(SlotRef.InBox(0, 0), 448); // Lucario

        var expected = (await ApiJson($"/api/saves/{_game}/pokedex/448"))!["recommendation"];
        var forPokemon = await CallOk("get_recommended_build", Slot(0, 0));
        var forSpecies = await CallOk("get_recommended_build", new { gameId = _game, species = 448 });

        Assert.True(JsonNode.DeepEquals(expected, forPokemon), forPokemon!.ToJsonString());
        Assert.True(JsonNode.DeepEquals(expected, forSpecies));
        Assert.Equal(510, forPokemon!["evs"]!.AsArray().Sum(e => e!.GetValue<int>()));
        Assert.InRange(forPokemon["moves"]!.AsArray().Count, 1, 4);
        Assert.False(string.IsNullOrEmpty(forPokemon["role"]!.GetValue<string>()));
    }

    [Fact]
    public async Task Equipping_the_build_sets_its_nature_evs_and_moves_and_dirties_the_session()
    {
        await OpenGame();
        await PutPokemon(SlotRef.InBox(0, 0), 448, level: 60);
        await CallOk("save_game", new { gameId = _game, force = true });
        var build = (await CallOk("get_recommended_build", Slot(0, 0)))!;

        await CallOk("equip_recommended_build", Slot(0, 0));

        var pokemon = (await CallOk("get_pokemon", Slot(0, 0)))!;
        Assert.Equal(build["nature"]!.GetValue<int>(), pokemon["nature"]!.GetValue<int>());
        Assert.Equal(build["evs"]!.AsArray().Select(e => e!.GetValue<int>()), pokemon["evs"]!.AsArray().Select(e => e!.GetValue<int>()));
        var moves = pokemon["moves"]!.AsArray().Select(m => m!["move"]!.GetValue<int>()).Where(m => m != 0);
        Assert.Equal(build["moves"]!.AsArray().Select(m => m!["id"]!.GetValue<int>()), moves);
        Assert.True(await SessionDirty());
    }

    // ----- AC-13 to AC-16 ---------------------------------------------------------------------

    [Fact]
    public async Task A_manual_backup_with_a_label_appears_in_the_list()
    {
        var created = await CallOk("create_backup", new { gameId = _game, label = "antes del torneo" });

        var backups = (await CallOk("list_backups", new { titleId = _game }))!.AsArray();
        var backup = Assert.Single(backups)!;
        Assert.Equal(created!["id"]!.GetValue<string>(), backup["id"]!.GetValue<string>());
        Assert.Equal(BackupReason.Manual, backup["reason"]!.GetValue<string>());
        Assert.Equal("antes del torneo", backup["label"]!.GetValue<string>());
    }

    [Fact]
    public async Task An_exported_backup_imported_back_is_a_new_imported_backup_with_the_same_save()
    {
        var original = (await CallOk("create_backup", new { gameId = _game }))!["id"]!.GetValue<string>();

        var archive = (await CallOk("export_backup", new { backupId = original }))!;
        var imported = (await CallOk("import_backup", new { dataBase64 = archive["dataBase64"]!.GetValue<string>(), label = "copia" }))!;

        var importedId = imported["id"]!.GetValue<string>();
        Assert.NotEqual(original, importedId);
        Assert.Equal(BackupReason.Imported, imported["reason"]!.GetValue<string>());
        var backups = _app.Services.GetRequiredService<BackupService>();
        Assert.Equal(File.ReadAllBytes(backups.GetSaveFilePath(original)), File.ReadAllBytes(backups.GetSaveFilePath(importedId)));
    }

    [Fact]
    public async Task Restoring_while_azahar_runs_without_force_fails_and_changes_nothing()
    {
        var backup = (await CallOk("create_backup", new { gameId = _game }))!["id"]!.GetValue<string>();
        File.WriteAllBytes(_azahar.SavePath(_game), FakeAzahar.CreateSave(GameVersion.US, "Otro"));
        var before = SaveOnDisk();
        _azaharRunning = true;

        var error = await CallError("restore_backup", new { backupId = backup });

        Assert.Equal(Texts.Get("backup.azaharOpenRestore", "es"), error);
        Assert.Equal(before, SaveOnDisk());
        Assert.Single((await CallOk("list_backups"))!.AsArray());
    }

    [Fact]
    public async Task Restoring_a_backup_creates_a_safety_backup_replaces_the_save_and_closes_the_session()
    {
        var backup = (await CallOk("create_backup", new { gameId = _game }))!["id"]!.GetValue<string>();
        var backedUp = SaveOnDisk();
        await OpenGame();
        await PutPokemon(SlotRef.InBox(0, 0), 25);
        await CallOk("save_game", new { gameId = _game });
        Assert.NotEqual(backedUp, SaveOnDisk());

        var restored = (await CallOk("restore_backup", new { backupId = backup }))!;

        Assert.Equal(BackupReason.BeforeRestore, restored["safetyBackup"]!["reason"]!.GetValue<string>());
        Assert.Equal(backedUp, SaveOnDisk());
        Assert.Equal(HttpStatusCode.NotFound, (await _http.GetAsync($"/api/saves/{_game}")).StatusCode);
    }

    // ----- AC-17 to AC-19 ---------------------------------------------------------------------

    [Fact]
    public async Task Saving_a_dirty_session_writes_the_file_returns_the_before_write_backup_and_clears_dirty()
    {
        await OpenGame();
        await PutPokemon(SlotRef.InBox(1, 1), 725);

        var written = (await CallOk("save_game", new { gameId = _game }))!;

        Assert.Equal(BackupReason.BeforeWrite, written["backup"]!["reason"]!.GetValue<string>());
        Assert.False(written["info"]!["dirty"]!.GetValue<bool>());
        Assert.Equal(725, SaveSession.Open(_azahar.SavePath(_game)).GetBox(1).Slots[1].Species);
    }

    [Fact]
    public async Task Saving_while_azahar_runs_without_force_fails_and_leaves_the_file_unchanged()
    {
        await OpenGame();
        await PutPokemon(SlotRef.InBox(1, 1), 725);
        var before = SaveOnDisk();
        _azaharRunning = true;

        var error = await CallError("save_game", new { gameId = _game });

        Assert.Equal(Texts.Get("write.azaharOpen", "es"), error);
        Assert.Equal(before, SaveOnDisk());
        Assert.True(await SessionDirty());
    }

    [Fact]
    public async Task Discarding_changes_reloads_the_session_from_disk()
    {
        await OpenGame();
        await PutPokemon(SlotRef.InBox(0, 0), 25);

        var info = (await CallOk("discard_changes", new { gameId = _game }))!;

        Assert.False(info["dirty"]!.GetValue<bool>());
        Assert.False(await SessionDirty());
        Assert.Equal(0, await SpeciesAt(0, 0));
    }

    // ----- AC-20 ------------------------------------------------------------------------------

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task The_status_tool_reports_the_same_as_the_status_api(bool running)
    {
        _azaharRunning = running;

        var status = (await CallOk("azahar_status"))!;

        Assert.True(JsonNode.DeepEquals(await ApiJson("/api/status"), status));
        Assert.Equal(running, status["azaharRunning"]!.GetValue<bool>());
        Assert.True(status["azaharFound"]!.GetValue<bool>());
        Assert.Equal(_azahar.Paths.DataDir, status["dataDir"]!.GetValue<string>());
        Assert.True(status.AsObject().ContainsKey("executable"));
    }

    // ----- AC-21, AC-22 -----------------------------------------------------------------------

    [Fact]
    public async Task Slot_tools_on_a_game_without_an_open_session_fail_with_session_closed_and_no_side_effects()
    {
        var closed = Texts.Get("server.sessionClosed", "es");

        Assert.Equal(closed, await CallError("get_box", new { gameId = _game, box = 0 }));
        Assert.Equal(closed, await CallError("move_pokemon", Pair(0, 0, 0, 1)));
        Assert.Equal(closed, await CallError("delete_pokemon", Slot(0, 0)));
        Assert.Equal(closed, await CallError("equip_recommended_build", Slot(0, 0)));
        Assert.Equal(closed, await CallError("save_game", new { gameId = _game, force = true }));

        Assert.Equal(HttpStatusCode.NotFound, (await _http.GetAsync($"/api/saves/{_game}")).StatusCode);
        Assert.Empty((await CallOk("list_backups"))!.AsArray());
    }

    [Fact]
    public async Task Tool_errors_come_in_the_active_language()
    {
        (await _http.PutAsJsonAsync("/api/language", new LanguageRequest("en"))).EnsureSuccessStatusCode();

        Assert.Equal("The game is not open.", await CallError("get_party", new { gameId = _game }));
        Assert.Equal(Texts.Get("server.gameIdNotFound", "en", "nope"), await CallError("open_game", new { gameId = "nope" }));

        (await _http.PutAsJsonAsync("/api/language", new LanguageRequest("es"))).EnsureSuccessStatusCode();
        Assert.Equal("La partida no está abierta.", await CallError("get_party", new { gameId = _game }));
    }
}
