using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.DependencyInjection;
using PKHeX.Core;
using PokeManager.Core.Descriptions;
using PokeManager.Core.Saves;
using PokeManager.Server;

namespace PokeManager.Tests;

public sealed class DescriptionApiTests : IAsyncLifetime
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

    private const int Tackle = 33, Leftovers = 234;

    private async Task<PokemonDetail> DetailOfBulbasaur()
    {
        (await Edit("box/0/0", new PokemonEdit { Species = 1, Level = 20, Moves = [Tackle, 0, 0, 0], RelearnMoves = [Tackle, 0, 0, 0], HeldItem = Leftovers })).EnsureSuccessStatusCode();
        return await Get<PokemonDetail>($"/api/saves/{_game}/slots/box/0/0");
    }

    [Fact]
    public async Task El_detalle_en_espanol_trae_la_descripcion_de_movimientos_recordables_learnset_habilidad_y_objeto()
    {
        await StartAsync("es");
        await OpenSave();

        var detail = await DetailOfBulbasaur();

        var tackle = DescriptionCatalog.Move(Tackle, "es");
        Assert.NotNull(tackle);
        Assert.Equal(tackle, detail.Moves[0].Description);
        Assert.Equal(tackle, detail.RelearnMoves[0].Description);
        Assert.Null(detail.Moves[1].Description);
        Assert.NotEmpty(detail.Learnset.LevelUp);
        Assert.All(detail.Learnset.LevelUp, m => Assert.Equal(DescriptionCatalog.Move(m.Move, "es"), m.Description));
        Assert.NotEmpty(detail.Learnset.Machines);
        Assert.All(detail.Learnset.Machines, m => Assert.False(string.IsNullOrWhiteSpace(m.Description)));
        Assert.Equal(DescriptionCatalog.Ability(detail.Ability, "es"), detail.AbilityDescription);
        Assert.NotNull(detail.AbilityDescription);
        Assert.Equal(DescriptionCatalog.Item(Leftovers, "es"), detail.ItemDescription);
        Assert.NotNull(detail.ItemDescription);
        Assert.All(detail.Options.Abilities, a => Assert.Equal(DescriptionCatalog.Ability(a.Ability, "es"), a.Description));
        Assert.All(detail.Options.Abilities, a => Assert.NotNull(a.Description));
    }

    [Fact]
    public async Task Un_pokemon_sin_objeto_equipado_tiene_itemDescription_null_y_la_peticion_no_falla()
    {
        await StartAsync("es");
        await OpenSave();
        (await Edit("box/0/0", new PokemonEdit { Species = 1, Level = 20, HeldItem = 0 })).EnsureSuccessStatusCode();

        var detail = await Get<PokemonDetail>($"/api/saves/{_game}/slots/box/0/0");

        Assert.Null(detail.ItemDescription);
        Assert.NotNull(detail.AbilityDescription);
    }

    [Fact]
    public async Task El_meta_y_las_bolsas_en_ingles_traen_la_descripcion_en_ingles()
    {
        await StartAsync("en");
        await OpenSave();

        var meta = await Get<MetaDto>($"/api/saves/{_game}/meta");
        var bag = await Get<List<PouchDto>>($"/api/saves/{_game}/inventory");

        var english = DescriptionCatalog.Move(Tackle, "en");
        Assert.NotEqual(DescriptionCatalog.Move(Tackle, "es"), english);
        Assert.Equal(english, meta.Moves.Single(m => m.Id == Tackle).Description);
        Assert.Null(meta.Moves.Single(m => m.Id == 0).Description);
        Assert.Equal(DescriptionCatalog.Item(Leftovers, "en"), meta.HeldItems.Single(i => i.Id == Leftovers).Description);
        Assert.Null(meta.HeldItems.Single(i => i.Id == 0).Description);
        Assert.All(bag.SelectMany(p => p.LegalItems), item => Assert.Equal(DescriptionCatalog.Item(item.Id, "en"), item.Description));
        Assert.Contains(bag.SelectMany(p => p.LegalItems), item => item.Description is not null);
    }

    [Fact]
    public async Task Los_objetos_de_la_mochila_traen_su_descripcion()
    {
        await StartAsync("en");
        await OpenSave();
        var pouch = (await _http.PutAsJsonAsync($"/api/saves/{_game}/inventory/Items", new[] { new ItemCount(Leftovers, 1) }));
        pouch.EnsureSuccessStatusCode();

        var saved = (await pouch.Content.ReadFromJsonAsync<PouchDto>(Json))!;

        Assert.Equal(DescriptionCatalog.Item(Leftovers, "en"), saved.Items.Single().Description);
    }

    [Fact]
    public async Task Al_cambiar_el_idioma_las_descripciones_pasan_a_ingles()
    {
        await StartAsync("es");
        await OpenSave();
        await DetailOfBulbasaur();
        var spanish = await Get<PokemonDetail>($"/api/saves/{_game}/slots/box/0/0");

        (await SetLanguage("en")).EnsureSuccessStatusCode();
        var english = await Get<PokemonDetail>($"/api/saves/{_game}/slots/box/0/0");

        Assert.Equal(DescriptionCatalog.Move(Tackle, "es"), spanish.Moves[0].Description);
        Assert.Equal(DescriptionCatalog.Move(Tackle, "en"), english.Moves[0].Description);
        Assert.Equal(DescriptionCatalog.Item(Leftovers, "en"), english.ItemDescription);
        Assert.Equal(DescriptionCatalog.Ability(english.Ability, "en"), english.AbilityDescription);
        Assert.NotEqual(spanish.AbilityDescription, english.AbilityDescription);
    }

    [Fact]
    public async Task El_mejor_movimiento_del_combate_trae_su_descripcion()
    {
        await StartAsync("es");
        await OpenSave();
        (await Edit("party/0/0", new PokemonEdit { Species = 25, Level = 20, Moves = [Tackle, 0, 0, 0] })).EnsureSuccessStatusCode();

        var matchup = await Get<MatchupDto>($"/api/saves/{_game}/matchup/1?level=50");

        var best = matchup.Ranking.Select(e => e.BestMove).First(m => m is not null)!;
        Assert.Equal(DescriptionCatalog.Move(best.Move, "es"), best.Description);
        Assert.NotNull(best.Description);
    }
}
