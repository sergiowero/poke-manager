using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.DependencyInjection;
using PKHeX.Core;
using PokeManager.Core.Battle;
using PokeManager.Core.Pokedex;
using PokeManager.Core.Saves;
using PokeManager.Server;

namespace PokeManager.Tests;

public sealed class PokedexApiTests : IAsyncLifetime
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly FakeAzahar _azahar = new();
    private WebApplication _app = null!;
    private HttpClient _http = null!;
    private string _game = "";

    public async Task InitializeAsync()
    {
        _game = _azahar.AddGame(GameVersion.US).Id;
        _app = ServerApp.Build(new ServerOptions { Port = 0, AzaharUserDir = _azahar.UserDir, Paths = _azahar.Paths, Language = "es" });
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

    private async Task OpenSave() => (await _http.PostAsJsonAsync("/api/saves/open", new OpenRequest(_game))).EnsureSuccessStatusCode();

    private async Task<T> Get<T>(string url) => (await _http.GetFromJsonAsync<T>(url, Json))!;

    [Fact]
    public async Task El_pokedex_de_Ultrasol_ordena_por_el_numero_de_Alola_y_trae_los_datos_de_cada_entrada()
    {
        await OpenSave();

        var dex = await Get<PokedexDto>($"/api/saves/{_game}/pokedex");

        Assert.Equal("updated-alola", dex.MainDex);
        Assert.Equal(722, dex.Entries[0].Species);
        Assert.Equal(1, dex.Entries[0].RegionalNumber);
        Assert.Equal("Rowlet", dex.Entries[0].Name);
        Assert.Equal("alola", dex.Entries[0].Region);
        Assert.NotEmpty(dex.Entries[0].Types);
        Assert.NotEmpty(dex.Entries[0].Obtain);
        Assert.Equal("Pokédex Nacional", dex.Dexes[^1].Name);
    }

    [Fact]
    public async Task El_pokedex_responde_con_caught_en_cada_entrada_y_caughtCount_en_el_objeto()
    {
        Assert.True(SaveUtil.TryGetSaveFile(FakeAzahar.CreateSave(GameVersion.US), out var any, "main"));
        var sav = (SAV7)any!;
        sav.Zukan.SetCaught(25, true);
        sav.Zukan.SetSeen(26, true);
        var game = _azahar.AddGame(sav.Write(BinaryExportSetting.None).ToArray(), FakeAzahar.UltraSunTitle, "captured").Id;
        (await _http.PostAsJsonAsync("/api/saves/open", new OpenRequest(game))).EnsureSuccessStatusCode();

        var json = await _http.GetStringAsync($"/api/saves/{game}/pokedex");
        using var doc = JsonDocument.Parse(json);

        Assert.Equal(1, doc.RootElement.GetProperty("caughtCount").GetInt32());
        var entries = doc.RootElement.GetProperty("entries").EnumerateArray().ToList();
        Assert.All(entries, e => Assert.True(e.TryGetProperty("caught", out _)));
        Assert.True(entries.Single(e => e.GetProperty("species").GetInt32() == 25).GetProperty("caught").GetBoolean());
        Assert.False(entries.Single(e => e.GetProperty("species").GetInt32() == 26).GetProperty("caught").GetBoolean());
    }

    [Fact]
    public async Task El_detalle_de_una_especie_responde_con_su_descripcion_y_sus_metodos_de_obtencion()
    {
        await OpenSave();

        var detail = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/25");

        Assert.Equal("Pikachu", detail.Name);
        Assert.NotNull(detail.Description);
        Assert.NotEmpty(detail.Obtain);
        Assert.Equal(25, detail.NationalNumber);
        Assert.Contains(detail.Numbers, n => n.Dex == "updated-alola" && n.Number == 32);
    }

    [Fact]
    public async Task El_detalle_sin_forma_ni_nivel_responde_forma_0_nivel_50_con_seis_rangos()
    {
        await OpenSave();

        var detail = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/25");

        Assert.Equal(0, detail.Form);
        Assert.Equal(50, detail.Level);
        Assert.Equal(
            StatCalculator.Ranges(detail.BaseStats, 50, 7).Select(r => new StatRangeDto(r.Min, r.Max)),
            detail.StatRanges);
    }

    [Theory]
    [InlineData(0, 1)]
    [InlineData(150, 100)]
    [InlineData(75, 75)]
    public async Task El_nivel_pedido_se_limita_y_los_rangos_son_los_de_ese_nivel(int requested, int expected)
    {
        await OpenSave();

        var detail = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/25?level={requested}");

        Assert.Equal(expected, detail.Level);
        Assert.Equal(
            StatCalculator.Ranges(detail.BaseStats, expected, 7).Select(r => new StatRangeDto(r.Min, r.Max)),
            detail.StatRanges);
    }

    [Fact]
    public async Task El_detalle_de_Charizard_con_forma_1_trae_la_megaevolucion_con_la_misma_descripcion_y_sin_modificar_la_partida()
    {
        await OpenSave();
        var baseForm = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/6");

        var mega = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/6?form=1&level=70");

        Assert.Equal(1, mega.Form);
        Assert.Equal(70, mega.Level);
        Assert.False(string.IsNullOrEmpty(mega.FormName));
        Assert.Equal([78, 130, 111, 130, 85, 100], mega.BaseStats);
        Assert.Equal(["Fuego", "Dragón"], mega.Types.Select(t => t.Name));
        Assert.Equal(baseForm.Description, mega.Description);
        Assert.Equal(baseForm.Obtain.Select(m => m.Kind), mega.Obtain.Select(m => m.Kind));
        Assert.False((await Get<SaveInfo>($"/api/saves/{_game}")).Dirty);
    }

    [Fact]
    public async Task The_pokedex_detail_includes_the_localized_defensive_profile_of_the_form_without_neutral_multipliers()
    {
        await OpenSave();

        var detail = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/6");
        var mega = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/6?form=1");

        var rock = Assert.Single(detail.Defenses, d => d.Type == 5);
        Assert.Equal(4, rock.Multiplier);
        Assert.Equal("Roca", rock.Name);
        Assert.Equal(0, Assert.Single(detail.Defenses, d => d.Type == 4).Multiplier);
        Assert.DoesNotContain(detail.Defenses, d => d.Multiplier == 1);
        Assert.Equal(2, Assert.Single(mega.Defenses, d => d.Type == 15).Multiplier);
        Assert.DoesNotContain(mega.Defenses, d => d.Multiplier == 4);
        Assert.False((await Get<SaveInfo>($"/api/saves/{_game}")).Dirty);
    }

    [Fact]
    public async Task Una_forma_que_la_especie_no_tiene_responde_la_forma_base()
    {
        await OpenSave();

        var detail = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/25?form=99");

        Assert.Equal(0, detail.Form);
    }

    [Fact]
    public async Task El_API_propaga_la_forma_pedida_y_una_forma_inexistente_de_Charizard_responde_la_base_no_la_mega()
    {
        await OpenSave();
        var baseForm = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/6");
        var mega = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/6?form=1");

        var missing = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/6?form=99");

        Assert.Equal(1, mega.Form);
        Assert.NotEqual(baseForm.BaseStats, mega.BaseStats);
        Assert.Equal(0, missing.Form);
        Assert.Equal(baseForm.BaseStats, missing.BaseStats);
        Assert.Equal(baseForm.SpriteKey, missing.SpriteKey);
        Assert.Equal(baseForm.FormName, missing.FormName);
    }

    [Fact]
    public async Task El_detalle_de_Eevee_trae_la_familia_con_etapas_miembros_y_condiciones_sin_modificar_la_partida()
    {
        await OpenSave();

        var detail = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/133");

        Assert.Equal([0, 1], detail.Family.Select(s => s.Stage));
        Assert.Equal(8, detail.Family[1].Members.Count);
        Assert.Contains(detail.Family[1].Members, m => m.Species == 134 && m.Conditions.Single() == new EvolutionCondition("useItem", null, "Piedra Agua"));
        Assert.False((await Get<SaveInfo>($"/api/saves/{_game}")).Dirty);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(808)]
    [InlineData(100000)]
    public async Task Una_especie_ausente_del_juego_o_fuera_de_rango_responde_404_con_un_mensaje_en_el_idioma_activo(int species)
    {
        await OpenSave();

        var response = await _http.GetAsync($"/api/saves/{_game}/pokedex/{species}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var error = (await response.Content.ReadFromJsonAsync<ErrorResponse>(Json))!.Error;
        Assert.Equal("Esa especie no existe en este juego.", error);
        await _http.PutAsJsonAsync("/api/language", new LanguageRequest("en"));
        var english = await _http.GetAsync($"/api/saves/{_game}/pokedex/{species}");
        Assert.Equal("That species does not exist in this game.", (await english.Content.ReadFromJsonAsync<ErrorResponse>(Json))!.Error);
    }

    [Fact]
    public async Task Una_especie_que_no_es_un_numero_no_coincide_con_la_ruta()
    {
        await OpenSave();

        var response = await _http.GetAsync($"/api/saves/{_game}/pokedex/pikachu");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Sin_partida_abierta_el_pokedex_responde_404()
    {
        var response = await _http.GetAsync($"/api/saves/{_game}/pokedex");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Pedir_el_pokedex_y_un_detalle_no_marca_la_partida_como_modificada()
    {
        await OpenSave();

        await Get<PokedexDto>($"/api/saves/{_game}/pokedex");
        await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/25");

        Assert.False((await Get<SaveInfo>($"/api/saves/{_game}")).Dirty);
    }

    [Fact]
    public async Task Al_cambiar_el_idioma_la_lista_y_el_detalle_salen_en_el_nuevo_idioma()
    {
        await OpenSave();
        var spanish = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/25");

        await _http.PutAsJsonAsync("/api/language", new LanguageRequest("en"));
        var english = await Get<PokedexDetail>($"/api/saves/{_game}/pokedex/25");
        var dex = await Get<PokedexDto>($"/api/saves/{_game}/pokedex");

        Assert.NotEqual(spanish.Description, english.Description);
        Assert.Equal("Electric", english.Types[0].Name);
        Assert.Equal("National Pokédex", dex.Dexes[^1].Name);
    }
}
