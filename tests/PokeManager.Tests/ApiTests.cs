using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.DependencyInjection;
using PKHeX.Core;
using PokeManager.Core.Backups;
using PokeManager.Core.Saves;
using PokeManager.Server;

namespace PokeManager.Tests;

public sealed class ApiTests : IAsyncLifetime
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private const string FaviconSvg = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 8 8\"><circle cx=\"4\" cy=\"4\" r=\"3\"/></svg>";

    private readonly FakeAzahar _azahar = new();
    private readonly StubSprites _sprites = new();
    private WebApplication _app = null!;
    private HttpClient _http = null!;
    private string _game = "";

    public async Task InitializeAsync()
    {
        _game = _azahar.AddGame(GameVersion.US).Id;
        var webRoot = Path.Combine(_azahar.Root, "web");
        Directory.CreateDirectory(webRoot);
        File.WriteAllText(Path.Combine(webRoot, "index.html"), "<html>poke-manager-ui</html>");
        File.WriteAllText(Path.Combine(webRoot, "favicon.svg"), FaviconSvg);

        _app = ServerApp.Build(new ServerOptions
        {
            Port = 0,
            AzaharUserDir = _azahar.UserDir,
            Paths = _azahar.Paths,
            WebRoot = webRoot,
            SpriteHttpHandler = _sprites,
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
        _azahar.Dispose();
    }

    private async Task<T> Get<T>(string url) => (await _http.GetFromJsonAsync<T>(url, Json))!;

    private async Task OpenSave()
    {
        var response = await _http.PostAsJsonAsync("/api/saves/open", new OpenRequest(_game));
        response.EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task Games_lists_the_save_and_open_returns_its_info()
    {
        var games = await Get<List<GameDto>>("/api/games");
        var game = Assert.Single(games);
        Assert.Equal(_game, game.Game.Id);
        Assert.False(game.Open);

        await OpenSave();

        var info = await Get<SaveInfo>($"/api/saves/{_game}");
        Assert.Equal("US", info.Version);
        Assert.Equal(32, info.BoxCount);
        Assert.Equal("ultra-sun-ultra-moon", info.DittobaseGame);
        Assert.True((await Get<List<GameDto>>("/api/games"))[0].Open);
    }

    [Fact]
    public async Task Full_edit_flow_persists_to_disk_with_a_backup()
    {
        await OpenSave();

        var put = await _http.PutAsJsonAsync($"/api/saves/{_game}/slots/box/0/3", new PokemonEdit { Species = 725, Level = 20 });
        put.EnsureSuccessStatusCode();
        var created = (await put.Content.ReadFromJsonAsync<PokemonDetail>(Json))!;
        Assert.Equal("Litten", created.Summary.SpeciesName);

        var move = await _http.PostAsJsonAsync($"/api/saves/{_game}/slots/move",
            new SlotPair(SlotRef.InBox(0, 3), SlotRef.InBox(1, 0)));
        Assert.Equal(HttpStatusCode.NoContent, move.StatusCode);

        var box = await Get<BoxDto>($"/api/saves/{_game}/boxes/1");
        Assert.Equal(725, box.Slots[0].Species);
        Assert.Equal(30, box.Slots.Count);
        Assert.True((await Get<SaveInfo>($"/api/saves/{_game}")).Dirty);

        // Azahar may really be running on the machine that runs the tests, so the write is forced.
        var write = await _http.PostAsJsonAsync($"/api/saves/{_game}/write", new WriteRequest(Force: true));
        write.EnsureSuccessStatusCode();
        var written = (await write.Content.ReadFromJsonAsync<WriteResponse>(Json))!;
        Assert.False(written.Info.Dirty);
        Assert.Equal(BackupReason.BeforeWrite, written.Backup!.Reason);

        var onDisk = SaveSession.Open(_azahar.SavePath(_game));
        Assert.Equal(725, onDisk.GetBox(1).Slots[0].Species);
        Assert.Single(await Get<List<BackupManifest>>($"/api/backups?titleId={_game}"));
    }

    [Fact]
    public async Task El_detalle_del_hueco_incluye_el_learnset_por_nivel_y_las_MT()
    {
        await OpenSave();
        (await _http.PutAsJsonAsync($"/api/saves/{_game}/slots/box/0/0", new PokemonEdit { Species = 25 })).EnsureSuccessStatusCode();

        var detail = await Get<PokemonDetail>($"/api/saves/{_game}/slots/box/0/0");

        Assert.Contains(detail.Learnset.LevelUp, m => m.Move == 84 && m.Level == 1);
        Assert.Contains(detail.Learnset.Machines, m => m is { Kind: "TM", Number: 24, Move: 85 });
    }

    [Fact]
    public async Task The_slot_detail_json_includes_the_evolution_family_with_its_members()
    {
        await OpenSave();
        (await _http.PutAsJsonAsync($"/api/saves/{_game}/slots/box/0/0", new PokemonEdit { Species = 5 })).EnsureSuccessStatusCode();

        using var json = JsonDocument.Parse(await _http.GetStringAsync($"/api/saves/{_game}/slots/box/0/0"));

        var family = json.RootElement.GetProperty("family");
        Assert.Equal(3, family.GetArrayLength());
        var member = family[1].GetProperty("members")[0];
        Assert.Equal(5, member.GetProperty("species").GetInt32());
        Assert.Equal(0, member.GetProperty("form").GetInt32());
        Assert.False(string.IsNullOrEmpty(member.GetProperty("speciesName").GetString()));
        Assert.True(member.TryGetProperty("formName", out _));
        Assert.False(string.IsNullOrEmpty(member.GetProperty("spriteKey").GetString()));
        Assert.Equal(1, family[1].GetProperty("stage").GetInt32());
    }

    [Fact]
    public async Task Export_and_import_round_trip_through_the_api()
    {
        await OpenSave();
        (await _http.PutAsJsonAsync($"/api/saves/{_game}/slots/box/0/0", new PokemonEdit { Species = 25, Nickname = "Api" })).EnsureSuccessStatusCode();

        var export = await _http.GetAsync($"/api/saves/{_game}/slots/box/0/0/export");
        export.EnsureSuccessStatusCode();
        var bytes = await export.Content.ReadAsByteArrayAsync();
        Assert.EndsWith(".pk7", export.Content.Headers.ContentDisposition!.FileNameStar ?? export.Content.Headers.ContentDisposition.FileName);

        var import = await _http.PostAsync($"/api/saves/{_game}/slots/box/0/5/import", new ByteArrayContent(bytes));
        import.EnsureSuccessStatusCode();
        Assert.Equal("Api", (await import.Content.ReadFromJsonAsync<PokemonDetail>(Json))!.Summary.Nickname);
    }

    [Fact]
    public async Task Errors_come_back_as_json_with_a_readable_message()
    {
        var notOpen = await _http.GetAsync($"/api/saves/{_game}/boxes");
        Assert.Equal(HttpStatusCode.NotFound, notOpen.StatusCode);

        await OpenSave();
        var invalid = await _http.PutAsJsonAsync($"/api/saves/{_game}/slots/box/0/0", new PokemonEdit { Level = 5 });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        var error = (await invalid.Content.ReadFromJsonAsync<ErrorResponse>(Json))!;
        Assert.Contains("especie", error.Error);

        var unknownGame = await _http.PostAsJsonAsync("/api/saves/open", new OpenRequest("ffffffffffffffff"));
        Assert.Equal(HttpStatusCode.BadRequest, unknownGame.StatusCode);
    }

    [Fact]
    public async Task Matchup_returns_the_target_without_dirtying_the_save()
    {
        await OpenSave();

        var matchup = await Get<MatchupDto>($"/api/saves/{_game}/matchup/25?level=50");

        Assert.Equal(25, matchup.Target.Species);
        Assert.Equal([35, 55, 40, 50, 50, 90], matchup.Target.BaseStats);
        Assert.Empty(matchup.Ranking);
        Assert.False((await Get<SaveInfo>($"/api/saves/{_game}")).Dirty);
    }

    [Fact]
    public async Task Matchup_includes_the_evolution_family_without_dirtying_the_save()
    {
        await OpenSave();

        var matchup = await Get<MatchupDto>($"/api/saves/{_game}/matchup/133?level=50");

        Assert.Equal([0, 1], matchup.Target.Family.Select(s => s.Stage));
        Assert.Equal(133, Assert.Single(matchup.Target.Family[0].Members).Species);
        Assert.Equal(8, matchup.Target.Family[1].Members.Count);
        Assert.False((await Get<SaveInfo>($"/api/saves/{_game}")).Dirty);
    }

    [Fact]
    public async Task Matchup_includes_the_defensive_profile_without_dirtying_the_save()
    {
        await OpenSave();

        var matchup = await Get<MatchupDto>($"/api/saves/{_game}/matchup/6?level=50");

        var rock = Assert.Single(matchup.Target.Defenses, d => d.Type == 5);
        Assert.Equal(4, rock.Multiplier);
        Assert.False(string.IsNullOrEmpty(rock.Name));
        Assert.Equal(0, Assert.Single(matchup.Target.Defenses, d => d.Type == 4).Multiplier);
        Assert.DoesNotContain(matchup.Target.Defenses, d => d.Multiplier == 1);
        Assert.False((await Get<SaveInfo>($"/api/saves/{_game}")).Dirty);
    }

    [Theory]
    [InlineData("0")]
    [InlineData("999")]
    public async Task Matchup_of_an_unknown_species_is_a_bad_request_in_spanish(string species)
    {
        await OpenSave();

        var response = await _http.GetAsync($"/api/saves/{_game}/matchup/{species}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("especie", (await response.Content.ReadFromJsonAsync<ErrorResponse>(Json))!.Error);
    }

    [Fact]
    public async Task Restore_closes_the_open_session_so_stale_edits_cannot_be_written()
    {
        await OpenSave();
        var backup = (await (await _http.PostAsJsonAsync("/api/backups", new CreateBackupRequest(_game, "punto"))).Content.ReadFromJsonAsync<BackupManifest>(Json))!;
        Assert.Equal("punto", backup.Label);

        var restore = await _http.PostAsJsonAsync($"/api/backups/{backup.Id}/restore", new RestoreRequest(Force: true));
        restore.EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NotFound, (await _http.GetAsync($"/api/saves/{_game}")).StatusCode);
        Assert.Equal(2, (await Get<List<BackupManifest>>("/api/backups")).Count);
    }

    [Fact]
    public async Task A_backup_exported_here_imports_on_another_machine_and_restores_there()
    {
        var backup = (await (await _http.PostAsJsonAsync("/api/backups", new CreateBackupRequest(_game, "viaje"))).Content.ReadFromJsonAsync<BackupManifest>(Json))!;
        var export = await _http.GetAsync($"/api/backups/{backup.Id}/export");
        export.EnsureSuccessStatusCode();
        Assert.Equal("application/zip", export.Content.Headers.ContentType!.MediaType);
        Assert.EndsWith(".zip", export.Content.Headers.ContentDisposition!.FileNameStar ?? export.Content.Headers.ContentDisposition.FileName);
        Assert.Contains(backup.Id, export.Content.Headers.ContentDisposition.FileNameStar ?? export.Content.Headers.ContentDisposition.FileName);
        var archive = await export.Content.ReadAsByteArrayAsync();
        var originalSave = File.ReadAllBytes(SaveFile(_azahar));

        using var machine = new FakeAzahar();
        var otherGame = machine.AddGame(GameVersion.US, trainer: "Otro");
        await using var other = await StartServer(machine);
        var differentSave = File.ReadAllBytes(otherGame.SavePath);

        var import = await other.Http.PostAsync($"/api/backups/import?titleId={backup.TitleId}&label=Partida%20de%20Juan", new ByteArrayContent(archive));
        import.EnsureSuccessStatusCode();
        var imported = (await import.Content.ReadFromJsonAsync<BackupManifest>(Json))!;
        Assert.Equal(BackupReason.Imported, imported.Reason);
        Assert.Equal("Partida de Juan", imported.Label);
        Assert.Equal(backup.Sha256, imported.Sha256);
        Assert.Equal([imported.Id], (await other.Http.GetFromJsonAsync<List<BackupManifest>>($"/api/backups?titleId={backup.TitleId}", Json))!.Select(b => b.Id));

        (await other.Http.PostAsJsonAsync($"/api/backups/{imported.Id}/restore", new RestoreRequest(Force: true))).EnsureSuccessStatusCode();

        Assert.Equal(originalSave, File.ReadAllBytes(otherGame.SavePath));
        var all = (await other.Http.GetFromJsonAsync<List<BackupManifest>>("/api/backups", Json))!;
        Assert.Contains(all, b => b.Reason == BackupReason.BeforeRestore);
        Assert.Equal(differentSave, File.ReadAllBytes(Path.Combine(machine.Paths.BackupsDir, all.Single(b => b.Reason == BackupReason.BeforeRestore).Id, "data", "00000001", "main")));
    }

    [Theory]
    [InlineData("no-existe", "No existe el backup 'no-existe'.")]
    [InlineData("a..b", "Identificador de backup no válido: 'a..b'.")]
    public async Task Exporting_an_unknown_or_invalid_backup_is_a_localized_error(string id, string message)
    {
        var response = await _http.GetAsync($"/api/backups/{id}/export");

        Assert.False(response.IsSuccessStatusCode);
        Assert.Equal(message, (await response.Content.ReadFromJsonAsync<ErrorResponse>(Json))!.Error);
    }

    [Fact]
    public async Task Importing_an_empty_or_too_large_body_is_a_localized_error_and_creates_nothing()
    {
        var empty = await _http.PostAsync($"/api/backups/import?titleId={FakeAzahar.UltraSunTitle}", new ByteArrayContent([]));
        var huge = await _http.PostAsync($"/api/backups/import?titleId={FakeAzahar.UltraSunTitle}", new ByteArrayContent(new byte[BackupService.MaxArchiveBytes + 1]));

        foreach (var response in new[] { empty, huge })
        {
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            Assert.Equal("El archivo de backup está vacío o es demasiado grande.", (await response.Content.ReadFromJsonAsync<ErrorResponse>(Json))!.Error);
        }
        Assert.Empty(await Get<List<BackupManifest>>("/api/backups"));
    }

    [Fact]
    public async Task Importing_something_that_is_not_a_backup_or_is_from_another_game_is_refused_in_the_active_language()
    {
        (await _http.PutAsJsonAsync("/api/language", new LanguageRequest("en"))).EnsureSuccessStatusCode();
        var backup = (await (await _http.PostAsJsonAsync("/api/backups", new CreateBackupRequest(_game, null))).Content.ReadFromJsonAsync<BackupManifest>(Json))!;
        var archive = await _http.GetByteArrayAsync($"/api/backups/{backup.Id}/export");

        var junk = await _http.PostAsync($"/api/backups/import?titleId={backup.TitleId}", new ByteArrayContent("not a zip"u8.ToArray()));
        var otherGame = await _http.PostAsync("/api/backups/import?titleId=0004000000055d00", new ByteArrayContent(archive));

        Assert.Equal("The file is not a valid Poke Manager backup file.", (await junk.Content.ReadFromJsonAsync<ErrorResponse>(Json))!.Error);
        Assert.Contains("is for", (await otherGame.Content.ReadFromJsonAsync<ErrorResponse>(Json))!.Error);
        Assert.Single(await Get<List<BackupManifest>>("/api/backups"));
    }

    private static string SaveFile(FakeAzahar azahar) => azahar.SavePath(FakeAzahar.UltraSunTitle);

    private sealed class Server(WebApplication app, HttpClient http) : IAsyncDisposable
    {
        public HttpClient Http { get; } = http;

        public async ValueTask DisposeAsync()
        {
            Http.Dispose();
            await app.StopAsync();
            await app.DisposeAsync();
        }
    }

    private static async Task<Server> StartServer(FakeAzahar azahar, HttpMessageHandler? sprites = null)
    {
        var app = ServerApp.Build(new ServerOptions { Port = 0, AzaharUserDir = azahar.UserDir, Paths = azahar.Paths, SpriteHttpHandler = sprites ?? new StubSprites() });
        await app.StartAsync();
        var address = app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.First();
        return new Server(app, new HttpClient { BaseAddress = new Uri(address) });
    }

    [Fact]
    public async Task Requests_from_other_sites_are_refused()
    {
        var crossOrigin = new HttpRequestMessage(HttpMethod.Post, "/api/saves/open") { Content = JsonContent.Create(new OpenRequest(_game)) };
        crossOrigin.Headers.Add("Origin", "https://evil.example");
        Assert.Equal(HttpStatusCode.Forbidden, (await _http.SendAsync(crossOrigin)).StatusCode);

        var rebinding = new HttpRequestMessage(HttpMethod.Get, "/api/games");
        rebinding.Headers.Host = "evil.example";
        Assert.Equal(HttpStatusCode.Forbidden, (await _http.SendAsync(rebinding)).StatusCode);

        var sameOrigin = new HttpRequestMessage(HttpMethod.Get, "/api/games");
        sameOrigin.Headers.Add("Origin", _http.BaseAddress!.GetLeftPart(UriPartial.Authority));
        Assert.Equal(HttpStatusCode.OK, (await _http.SendAsync(sameOrigin)).StatusCode);
    }

    [Fact]
    public async Task Sprites_are_downloaded_once_then_served_from_the_cache()
    {
        var first = await _http.GetAsync("/api/sprites/pokemon/shiny/pikachu.png");
        var second = await _http.GetAsync("/api/sprites/pokemon/shiny/pikachu.png");

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal("image/png", first.Content.Headers.ContentType!.MediaType);
        Assert.Equal(StubSprites.Png, await second.Content.ReadAsByteArrayAsync());
        Assert.Equal(["https://play.pokemonshowdown.com/sprites/gen5-shiny/pikachu.png"], _sprites.Requested);

        Assert.Equal(HttpStatusCode.OK, (await _http.GetAsync("/api/sprites/items/master-ball.png")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _http.GetAsync("/api/sprites/pokemon/missing.png")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _http.GetAsync("/api/sprites/pokemon/..%2F..%2Fsecret")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _http.GetAsync("/api/sprites/other/pikachu.png")).StatusCode);
    }

    [Fact]
    public async Task A_form_without_its_own_sprite_falls_back_to_the_species_sprite_and_is_cached_under_the_requested_key()
    {
        var provider = new FormFallbackSprites(existing: ["gen5/foo.png", "gen5-shiny/foo.png"]);
        await using var server = await StartServer(_azahar, provider);

        var response = await server.Http.GetAsync("/api/sprites/pokemon/foo-bar.png");
        var shiny = await server.Http.GetAsync("/api/sprites/pokemon/shiny/foo-bar.png");
        var again = await server.Http.GetAsync("/api/sprites/pokemon/foo-bar.png");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("image/png", response.Content.Headers.ContentType!.MediaType);
        Assert.Equal(StubSprites.Png, await response.Content.ReadAsByteArrayAsync());
        Assert.Equal(HttpStatusCode.OK, shiny.StatusCode);
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
        Assert.True(File.Exists(Path.Combine(_azahar.Paths.SpritesDir, "pokemon", "foo-bar.png")));
        Assert.True(File.Exists(Path.Combine(_azahar.Paths.SpritesDir, "pokemon", "shiny", "foo-bar.png")));
        Assert.Equal(
        [
            "https://play.pokemonshowdown.com/sprites/gen5/foo-bar.png",
            "https://play.pokemonshowdown.com/sprites/gen5/foo.png",
            "https://play.pokemonshowdown.com/sprites/gen5-shiny/foo-bar.png",
            "https://play.pokemonshowdown.com/sprites/gen5-shiny/foo.png",
        ], provider.Requested);
    }

    [Fact]
    public async Task A_form_whose_species_sprite_is_also_missing_stays_a_404_and_the_miss_is_remembered()
    {
        var provider = new FormFallbackSprites(existing: []);
        await using var server = await StartServer(_azahar, provider);

        Assert.Equal(HttpStatusCode.NotFound, (await server.Http.GetAsync("/api/sprites/pokemon/foo-bar.png")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await server.Http.GetAsync("/api/sprites/pokemon/foo-bar.png")).StatusCode);

        Assert.Equal(
        [
            "https://play.pokemonshowdown.com/sprites/gen5/foo-bar.png",
            "https://play.pokemonshowdown.com/sprites/gen5/foo.png",
        ], provider.Requested);
        Assert.False(File.Exists(Path.Combine(_azahar.Paths.SpritesDir, "pokemon", "foo-bar.png")));
    }

    [Fact]
    public async Task A_transient_failure_on_a_form_sprite_does_not_fall_back_to_the_species_nor_cache_it()
    {
        var provider = new FormFallbackSprites(existing: ["gen5/foo.png"], failing: HttpStatusCode.TooManyRequests);
        await using var server = await StartServer(_azahar, provider);

        Assert.Equal(HttpStatusCode.NotFound, (await server.Http.GetAsync("/api/sprites/pokemon/foo-bar.png")).StatusCode);

        Assert.Equal(["https://play.pokemonshowdown.com/sprites/gen5/foo-bar.png"], provider.Requested);
        Assert.False(File.Exists(Path.Combine(_azahar.Paths.SpritesDir, "pokemon", "foo-bar.png")));
    }

    [Fact]
    public async Task An_hd_sprite_is_the_home_render_cached_apart_from_the_pixel_sprite()
    {
        var provider = new FormFallbackSprites(existing: ["home/foo.png", "home-shiny/foo.png", "gen5/foo.png"]);
        await using var server = await StartServer(_azahar, provider);

        var hd = await server.Http.GetAsync("/api/sprites/pokemon-hd/foo.png");
        var shiny = await server.Http.GetAsync("/api/sprites/pokemon-hd/shiny/foo.png");
        var again = await server.Http.GetAsync("/api/sprites/pokemon-hd/foo.png");
        var pixel = await server.Http.GetAsync("/api/sprites/pokemon/foo.png");

        Assert.Equal(HttpStatusCode.OK, hd.StatusCode);
        Assert.Equal("image/png", hd.Content.Headers.ContentType!.MediaType);
        Assert.Equal(HttpStatusCode.OK, shiny.StatusCode);
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
        Assert.Equal(HttpStatusCode.OK, pixel.StatusCode);
        Assert.True(File.Exists(Path.Combine(_azahar.Paths.SpritesDir, "pokemon-hd", "foo.png")));
        Assert.True(File.Exists(Path.Combine(_azahar.Paths.SpritesDir, "pokemon-hd", "shiny", "foo.png")));
        Assert.Equal(
        [
            "https://play.pokemonshowdown.com/sprites/home/foo.png",
            "https://play.pokemonshowdown.com/sprites/home-shiny/foo.png",
            "https://play.pokemonshowdown.com/sprites/gen5/foo.png",
        ], provider.Requested);
    }

    [Fact]
    public async Task An_hd_sprite_missing_from_home_falls_back_to_the_pixel_sprite_of_the_form_then_of_the_species()
    {
        var provider = new FormFallbackSprites(existing: ["gen5/foo.png", "gen5/egg.png"]);
        await using var server = await StartServer(_azahar, provider);

        Assert.Equal(HttpStatusCode.OK, (await server.Http.GetAsync("/api/sprites/pokemon-hd/egg.png")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await server.Http.GetAsync("/api/sprites/pokemon-hd/foo-bar.png")).StatusCode);

        Assert.Equal(
        [
            "https://play.pokemonshowdown.com/sprites/home/egg.png",
            "https://play.pokemonshowdown.com/sprites/gen5/egg.png",
            "https://play.pokemonshowdown.com/sprites/home/foo-bar.png",
            "https://play.pokemonshowdown.com/sprites/gen5/foo-bar.png",
            "https://play.pokemonshowdown.com/sprites/gen5/foo.png",
        ], provider.Requested);
        Assert.True(File.Exists(Path.Combine(_azahar.Paths.SpritesDir, "pokemon-hd", "foo-bar.png")));
    }

    [Fact]
    public async Task A_transient_failure_on_an_hd_sprite_does_not_fall_back_nor_cache_it()
    {
        var provider = new FormFallbackSprites(existing: ["gen5/foo-bar.png"], failing: HttpStatusCode.ServiceUnavailable, failingPrefix: "home/");
        await using var server = await StartServer(_azahar, provider);

        Assert.Equal(HttpStatusCode.NotFound, (await server.Http.GetAsync("/api/sprites/pokemon-hd/foo-bar.png")).StatusCode);

        Assert.Equal(["https://play.pokemonshowdown.com/sprites/home/foo-bar.png"], provider.Requested);
        Assert.False(File.Exists(Path.Combine(_azahar.Paths.SpritesDir, "pokemon-hd", "foo-bar.png")));
    }

    private sealed class FormFallbackSprites(string[] existing, HttpStatusCode failing = HttpStatusCode.NotFound, string? failingPrefix = null) : HttpMessageHandler
    {
        public List<string> Requested { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var url = request.RequestUri!.ToString();
            lock (Requested)
                Requested.Add(url);
            var path = url["https://play.pokemonshowdown.com/sprites/".Length..];
            return Task.FromResult(existing.Contains(path)
                ? new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(StubSprites.Png) }
                : new HttpResponseMessage(path.EndsWith("-bar.png") && (failingPrefix is null || path.StartsWith(failingPrefix)) ? failing : HttpStatusCode.NotFound));
        }
    }

    [Fact]
    public async Task Web_ui_is_served_at_the_root_and_for_client_side_routes()
    {
        Assert.Contains("poke-manager-ui", await _http.GetStringAsync("/"));
        Assert.Contains("poke-manager-ui", await _http.GetStringAsync("/boxes/3"));
        Assert.Equal(HttpStatusCode.NotFound, (await _http.GetAsync("/api/nope")).StatusCode);
    }

    [Fact]
    public async Task A_nested_web_route_returns_index_html_while_an_unknown_api_route_stays_a_404_json()
    {
        var page = await _http.GetAsync("/pokedex/25");
        Assert.Equal(HttpStatusCode.OK, page.StatusCode);
        Assert.Contains("poke-manager-ui", await page.Content.ReadAsStringAsync());

        var api = await _http.GetAsync("/api/unknown");
        Assert.Equal(HttpStatusCode.NotFound, api.StatusCode);
        Assert.Equal("application/json", api.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Favicon_is_served_from_the_web_root_as_svg_and_not_as_the_index_fallback()
    {
        var response = await _http.GetAsync("/favicon.svg");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("image/svg+xml", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(FaviconSvg, await response.Content.ReadAsStringAsync());
    }

    private sealed class StubSprites : HttpMessageHandler
    {
        public static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47];
        public List<string> Requested { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var url = request.RequestUri!.ToString();
            lock (Requested)
                Requested.Add(url);
            var response = url.Contains("missing")
                ? new HttpResponseMessage(HttpStatusCode.NotFound)
                : new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(Png) };
            return Task.FromResult(response);
        }
    }
}
