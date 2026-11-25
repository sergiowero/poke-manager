using PKHeX.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Saves;

namespace PokeManager.Tests;

/// <summary>How each member of an evolution family evolves from its pre-evolution, as shown by the Pokédex detail. Read-only.</summary>
public sealed class EvolutionConditionTests : IDisposable
{
    private const int Charmander = 4, Charmeleon = 5, Charizard = 6, Haunter = 93, Gengar = 94, Tauros = 128, Eevee = 133;
    private const int Vaporeon = 134, Jolteon = 135, Flareon = 136, Espeon = 196, Umbreon = 197, Leafeon = 470, Glaceon = 471, Sylveon = 700;
    private const int Feebas = 349, Milotic = 350, Crabrawler = 739, Crabominable = 740, Inkay = 686, Malamar = 687;
    private const int Pancham = 674, Pangoro = 675, Shelmet = 616, Accelgor = 617, Karrablast = 588, Escavalier = 589;
    private const int Rockruff = 744, Lycanroc = 745, Cosmoem = 790, Solgaleo = 791;

    private readonly FakeAzahar _azahar = new();

    public void Dispose() => _azahar.Dispose();

    private SaveSession UltraSun(string? language = null) => SaveSession.Open(_azahar.AddGame(GameVersion.US), language);

    private static List<EvolutionCondition> ConditionsOf(PokedexDetail detail, int species, int form = 0) =>
        [.. detail.Family.SelectMany(s => s.Members).Single(m => m.Species == species && m.Form == form).Conditions];

    private static EvolutionCondition Single(PokedexDetail detail, int species, int form = 0) =>
        Assert.Single(ConditionsOf(detail, species, form));

    [Fact]
    public void Eevee_tiene_a_Eevee_en_la_etapa_0_y_sus_8_evoluciones_en_la_etapa_1_cada_una_con_su_condicion()
    {
        var detail = UltraSun("es").GetPokedexDetail(Eevee)!;

        Assert.Equal([0, 1], detail.Family.Select(s => s.Stage));
        Assert.Equal(Eevee, Assert.Single(detail.Family[0].Members).Species);
        Assert.Equal(8, detail.Family[1].Members.Count);
        Assert.Empty(ConditionsOf(detail, Eevee));
        Assert.Equal(new EvolutionCondition("useItem", null, "Piedra Agua"), Single(detail, Vaporeon));
        Assert.Equal(new EvolutionCondition("useItem", null, "Piedra Trueno"), Single(detail, Jolteon));
        Assert.Equal(new EvolutionCondition("useItem", null, "Piedra Fuego"), Single(detail, Flareon));
        Assert.Equal("friendshipDay", Single(detail, Espeon).Kind);
        Assert.Equal("friendshipNight", Single(detail, Umbreon).Kind);
        Assert.Equal("mossRock", Single(detail, Leafeon).Kind);
        Assert.Equal("iceRock", Single(detail, Glaceon).Kind);
        Assert.Equal(new EvolutionCondition("affectionMoveType", null, "Hada"), Single(detail, Sylveon));
    }

    [Fact]
    public void Charmeleon_tiene_la_linea_completa_y_cada_eslabon_su_nivel()
    {
        var detail = UltraSun().GetPokedexDetail(Charmeleon)!;

        Assert.Equal([[Charmander], [Charmeleon], [Charizard]], detail.Family.Select(s => s.Members.Select(m => m.Species).ToList()));
        Assert.Empty(ConditionsOf(detail, Charmander));
        Assert.Equal(new EvolutionCondition("level", 16, null), Single(detail, Charmeleon));
        Assert.Equal(new EvolutionCondition("level", 36, null), Single(detail, Charizard));
    }

    [Fact]
    public void Gengar_en_una_familia_sin_ramas_muestra_el_intercambio()
    {
        var detail = UltraSun().GetPokedexDetail(Haunter)!;

        Assert.Equal("trade", Single(detail, Gengar).Kind);
    }

    [Fact]
    public void Tauros_tiene_una_sola_etapa_con_un_solo_miembro_y_sin_condiciones()
    {
        var detail = UltraSun().GetPokedexDetail(Tauros)!;

        var stage = Assert.Single(detail.Family);
        Assert.Empty(Assert.Single(stage.Members).Conditions);
    }

    [Fact]
    public void El_nombre_del_objeto_de_la_condicion_sigue_el_idioma_activo()
    {
        var session = UltraSun("en");
        Assert.Equal("Water Stone", Single(session.GetPokedexDetail(Eevee)!, Vaporeon).Detail);

        session.SetLanguage("es");

        Assert.Equal("Piedra Agua", Single(session.GetPokedexDetail(Eevee)!, Vaporeon).Detail);
    }

    [Fact]
    public void Milotic_lista_todas_las_formas_de_alcanzarlo()
    {
        var detail = UltraSun("en").GetPokedexDetail(Feebas)!;

        var kinds = ConditionsOf(detail, Milotic);
        Assert.Equal(2, kinds.Count);
        Assert.Contains(new EvolutionCondition("tradeHeldItem", null, "Prism Scale"), kinds);
        Assert.Contains(kinds, c => c.Kind == "beauty");
    }

    [Fact]
    public void Crabominable_evoluciona_en_el_monte_Lanakila()
    {
        var detail = UltraSun().GetPokedexDetail(Crabrawler)!;

        Assert.Equal("mountLanakila", Single(detail, Crabominable).Kind);
    }

    [Fact]
    public void Malamar_evoluciona_con_la_consola_del_reves_al_nivel_30()
    {
        var detail = UltraSun().GetPokedexDetail(Inkay)!;

        Assert.Equal(new EvolutionCondition("inverted", 30, null), Single(detail, Malamar));
    }

    [Fact]
    public void Solgaleo_evoluciona_en_su_version_y_Lycanroc_de_dia_o_de_noche_segun_la_forma()
    {
        var session = UltraSun("en");

        Assert.Equal(new EvolutionCondition("version", 53, "Ultra Sun"), Single(session.GetPokedexDetail(Cosmoem)!, Solgaleo));
        var rockruff = session.GetPokedexDetail(Rockruff)!;
        Assert.Equal("versionDay", Single(rockruff, Lycanroc, 0).Kind);
        Assert.Equal("versionNight", Single(rockruff, Lycanroc, 1).Kind);
    }

    [Fact]
    public void Un_metodo_sin_texto_especifico_se_marca_como_especial_y_nunca_falla()
    {
        var session = UltraSun();
        var species = Enumerable.Range(1, 807).Select(s => session.GetPokedexDetail(s)).OfType<PokedexDetail>().ToList();

        var conditions = species.SelectMany(d => d.Family).SelectMany(s => s.Members).SelectMany(m => m.Conditions).ToList();

        Assert.All(conditions, c => Assert.False(string.IsNullOrEmpty(c.Kind)));
        Assert.All(species, d =>
        {
            Assert.Empty(d.Family[0].Members.SelectMany(m => m.Conditions));
            Assert.All(d.Family.Skip(1).SelectMany(s => s.Members), m => Assert.NotEmpty(m.Conditions));
        });
    }

    [Fact]
    public void Pancham_evoluciona_a_Pangoro_sin_perder_el_nivel_ni_inventar_un_tipo()
    {
        var detail = UltraSun("es").GetPokedexDetail(Pancham)!;

        var condition = Single(detail, Pangoro);

        Assert.Equal(32, condition.Level);
        Assert.Equal("special", condition.Kind);
        Assert.Null(condition.Detail);
    }

    [Fact]
    public void Shelmet_y_Karrablast_se_intercambian_entre_si_y_nunca_con_un_nombre_vacio()
    {
        var session = UltraSun("es");

        var accelgor = Single(session.GetPokedexDetail(Shelmet)!, Accelgor);
        var escavalier = Single(session.GetPokedexDetail(Karrablast)!, Escavalier);

        Assert.Equal(new EvolutionCondition("tradeSpecies", null, "Karrablast"), accelgor);
        Assert.Equal(new EvolutionCondition("tradeSpecies", null, "Shelmet"), escavalier);
    }

    [Fact]
    public void Ninguna_condicion_con_detalle_trae_un_nombre_vacio_o_de_relleno()
    {
        var session = UltraSun("es");
        var conditions = Enumerable.Range(1, 807).Select(s => session.GetPokedexDetail(s)).OfType<PokedexDetail>()
            .SelectMany(d => d.Family).SelectMany(s => s.Members).SelectMany(m => m.Conditions)
            .Where(c => c.Detail is not null).ToList();

        Assert.All(conditions, c => Assert.DoesNotContain("---", c.Detail));
        Assert.All(conditions, c => Assert.False(string.IsNullOrWhiteSpace(c.Detail)));
    }

    [Fact]
    public void Pedir_el_detalle_no_marca_la_partida_como_modificada()
    {
        var session = UltraSun();

        session.GetPokedexDetail(Eevee);

        Assert.False(session.Dirty);
    }
}
