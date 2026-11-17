using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.DependencyInjection;
using PKHeX.Core;
using PokeManager.Core.Saves;
using PokeManager.Server;

namespace PokeManager.Tests;

public sealed class LocalizationApiTests : IAsyncLifetime
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly FakeAzahar _azahar = new();
    private WebApplication? _app;
    private HttpClient _http = null!;
    private string _game = "";

    public Task InitializeAsync()
    {
        _game = _azahar.AddGame(GameVersion.US).Id;
        return Task.CompletedTask;
    }

    public async Task DisposeAsync()
    {
        await StopAsync();
        _azahar.Dispose();
    }

    private async Task StartAsync(string? language = null)
    {
        _app = ServerApp.Build(new ServerOptions { Port = 0, AzaharUserDir = _azahar.UserDir, Paths = _azahar.Paths, Language = language });
        await _app.StartAsync();
        var address = _app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.First();
        _http = new HttpClient { BaseAddress = new Uri(address) };
    }

    private async Task StopAsync()
    {
        _http?.Dispose();
        if (_app is null)
            return;
        await _app.StopAsync();
        await _app.DisposeAsync();
        _app = null;
    }

    private async Task<T> Get<T>(string url) => (await _http.GetFromJsonAsync<T>(url, Json))!;

    private Task<HttpResponseMessage> SetLanguage(string? language) =>
        _http.PutAsJsonAsync("/api/language", new LanguageRequest(language));

    private async Task<string> ActiveLanguage() => (await Get<StatusDto>("/api/status")).Language;

    private async Task OpenSave() => (await _http.PostAsJsonAsync("/api/saves/open", new OpenRequest(_game))).EnsureSuccessStatusCode();

    private Task<HttpResponseMessage> Edit(string slot, PokemonEdit edit) => _http.PutAsJsonAsync($"/api/saves/{_game}/slots/{slot}", edit);

    private async Task<string> Error(HttpResponseMessage response) => (await response.Content.ReadFromJsonAsync<ErrorResponse>(Json))!.Error;

    [Fact]
    public async Task The_language_is_spanish_when_nothing_was_chosen_or_saved()
    {
        await StartAsync();

        Assert.Equal("es", await ActiveLanguage());
    }

    [Fact]
    public async Task Choosing_english_is_remembered_after_restarting_the_server()
    {
        await StartAsync();

        var response = await SetLanguage("en");

        response.EnsureSuccessStatusCode();
        Assert.Equal("en", await ActiveLanguage());
        await StopAsync();
        await StartAsync();
        Assert.Equal("en", await ActiveLanguage());
    }

    [Fact]
    public async Task An_explicit_language_at_startup_wins_over_the_saved_one_and_is_kept()
    {
        await StartAsync();
        (await SetLanguage("en")).EnsureSuccessStatusCode();
        await StopAsync();

        await StartAsync("es");
        Assert.Equal("es", await ActiveLanguage());
        await StopAsync();

        await StartAsync();
        Assert.Equal("es", await ActiveLanguage());
    }

    [Theory]
    [InlineData("fr")]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(null)]
    public async Task An_unsupported_language_is_a_bad_request_in_the_active_language_and_changes_nothing(string? language)
    {
        await StartAsync();

        var spanish = await SetLanguage(language);
        Assert.Equal(HttpStatusCode.BadRequest, spanish.StatusCode);
        Assert.StartsWith("Idioma no admitido", await Error(spanish));
        Assert.Equal("es", await ActiveLanguage());

        (await SetLanguage("en")).EnsureSuccessStatusCode();
        var english = await SetLanguage(language);
        Assert.Equal(HttpStatusCode.BadRequest, english.StatusCode);
        Assert.StartsWith("Unsupported language", await Error(english));
        Assert.Equal("en", await ActiveLanguage());
    }

    [Fact]
    public async Task A_request_without_a_body_is_a_bad_request()
    {
        await StartAsync();

        var response = await _http.PutAsync("/api/language", null);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("es", await ActiveLanguage());
    }

    [Fact]
    public async Task A_pokemon_detail_names_its_moves_in_both_languages_following_the_selector()
    {
        await StartAsync();
        await OpenSave();
        (await Edit("box/0/0", new PokemonEdit { Species = 25, Level = 20, Moves = [33, 0, 0, 0] })).EnsureSuccessStatusCode();

        var spanish = await Get<PokemonDetail>($"/api/saves/{_game}/slots/box/0/0");
        (await SetLanguage("en")).EnsureSuccessStatusCode();
        var english = await Get<PokemonDetail>($"/api/saves/{_game}/slots/box/0/0");

        Assert.Equal("Placaje (Tackle)", spanish.Moves[0].Name);
        Assert.Equal("Tackle (Placaje)", english.Moves[0].Name);
    }

    [Fact]
    public async Task Changing_the_language_keeps_the_open_game_and_its_unsaved_changes()
    {
        await StartAsync();
        await OpenSave();
        (await Edit("box/0/0", new PokemonEdit { Species = 25, Level = 20, Moves = [33, 0, 0, 0], HeldItem = 234 })).EnsureSuccessStatusCode();
        Assert.True((await Get<SaveInfo>($"/api/saves/{_game}")).Dirty);

        (await SetLanguage("en")).EnsureSuccessStatusCode();

        var info = await Get<SaveInfo>($"/api/saves/{_game}");
        Assert.True(info.Dirty);
        Assert.Equal("en", info.Language);
        var meta = await Get<MetaDto>($"/api/saves/{_game}/meta");
        Assert.Equal("Thunderbolt (Rayo)", meta.Moves.Single(m => m.Id == 85).Name);
        Assert.Equal("Leftovers (Restos)", meta.HeldItems.Single(i => i.Id == 234).Name);
        var box = await Get<BoxDto>($"/api/saves/{_game}/boxes/0");
        Assert.Equal("Leftovers (Restos)", box.Slots[0].HeldItemName);
        Assert.Equal(25, box.Slots[0].Species);
        var bag = await Get<List<PouchDto>>($"/api/saves/{_game}/inventory");
        Assert.Equal("Items", bag.Single(p => p.Type == "Items").Name);
        Assert.Equal("Ultra Sun", info.GameName);
    }

    [Fact]
    public async Task Api_errors_are_in_english_with_english_selected_and_in_spanish_otherwise()
    {
        await StartAsync();
        await OpenSave();

        var spanishOpen = await _http.PostAsJsonAsync("/api/saves/open", new OpenRequest("ffffffffffffffff"));
        var spanishPouch = await _http.PutAsJsonAsync($"/api/saves/{_game}/inventory/Items", new[] { new ItemCount(155, 1) });
        (await SetLanguage("en")).EnsureSuccessStatusCode();
        var englishOpen = await _http.PostAsJsonAsync("/api/saves/open", new OpenRequest("ffffffffffffffff"));
        var englishPouch = await _http.PutAsJsonAsync($"/api/saves/{_game}/inventory/Items", new[] { new ItemCount(155, 1) });
        var englishClosed = await _http.GetAsync("/api/saves/0000/boxes");
        var englishRoute = await _http.GetAsync("/api/backups/nope/restore");

        Assert.Equal(HttpStatusCode.BadRequest, spanishOpen.StatusCode);
        Assert.Equal("No se encontró ninguna partida con id 'ffffffffffffffff'.", await Error(spanishOpen));
        Assert.Equal("'Baya Aranja (Oran Berry)' no pertenece a este bolsillo.", await Error(spanishPouch));
        Assert.Equal("No game with id 'ffffffffffffffff' was found.", await Error(englishOpen));
        Assert.Equal("'Oran Berry (Baya Aranja)' does not belong in this pouch.", await Error(englishPouch));
        Assert.Equal(HttpStatusCode.NotFound, englishClosed.StatusCode);
        Assert.Equal("The game is not open.", await Error(englishClosed));
        Assert.NotEqual(HttpStatusCode.OK, englishRoute.StatusCode);
    }

    [Fact]
    public async Task The_games_list_names_the_games_in_the_active_language()
    {
        await StartAsync();
        (await SetLanguage("en")).EnsureSuccessStatusCode();

        var games = await Get<List<GameDto>>("/api/games");

        Assert.Equal("Ultra Sun", games.Single().Game.GameName);
    }

    [Fact]
    public async Task Dittobase_links_and_sprite_keys_do_not_change_with_the_language()
    {
        await StartAsync();
        await OpenSave();
        (await Edit("box/0/0", new PokemonEdit { Species = 25, Level = 20, Moves = [33, 0, 0, 0], HeldItem = 234 })).EnsureSuccessStatusCode();
        var before = await Get<PokemonDetail>($"/api/saves/{_game}/slots/box/0/0");
        var metaBefore = await Get<MetaDto>($"/api/saves/{_game}/meta");

        (await SetLanguage("en")).EnsureSuccessStatusCode();
        var after = await Get<PokemonDetail>($"/api/saves/{_game}/slots/box/0/0");
        var metaAfter = await Get<MetaDto>($"/api/saves/{_game}/meta");

        Assert.Equal(before.HelpUrl, after.HelpUrl);
        Assert.Equal(before.ItemHelpUrl, after.ItemHelpUrl);
        Assert.Equal(before.Moves[0].HelpUrl, after.Moves[0].HelpUrl);
        Assert.Equal(before.Summary.SpriteKey, after.Summary.SpriteKey);
        Assert.Equal(before.Summary.ItemSpriteKey, after.Summary.ItemSpriteKey);
        Assert.Equal(metaBefore.Moves.OrderBy(m => m.Id).Select(m => (m.Id, m.HelpUrl)), metaAfter.Moves.OrderBy(m => m.Id).Select(m => (m.Id, m.HelpUrl)));
    }
}
