using PKHeX.Core;
using PokeManager.Core;
using PokeManager.Core.Pokedex;

namespace PokeManager.Tests;

/// <summary>How each species is obtained in the version of a save, from PKHeX's encounter data.</summary>
public sealed class ObtainFinderTests
{
    private const int Bulbasaur = 1, Rattata = 19, Raticate = 20, Pikachu = 25, Raichu = 26, Pichu = 172, Chespin = 650, Skrelp = 690, Dragalge = 691, Clauncher = 692, Clawitzer = 693, Magearna = 801;

    private static ObtainFinder For(GameVersion version, string language = "es") =>
        For(BlankSaveFile.Get(version, "Tester", LanguageID.Spanish), language);

    private static ObtainFinder For(SaveFile sav, string language = "es") => new(sav, GameInfo.GetStrings(language), language);

    private static ObtainFinder X(string language = "es") => For(GameVersion.X, language);

    private static ObtainFinder Sun(string language = "es") => For(GameVersion.SN, language);

    private static ObtainMethod Single(IEnumerable<ObtainMethod> methods, string kind) => Assert.Single(methods, m => m.Kind == kind);

    [Fact]
    public void Pikachu_en_X_se_encuentra_en_la_naturaleza_con_lugares_y_niveles()
    {
        var wild = Single(X().Methods(Pikachu), ObtainKinds.Wild);

        Assert.NotEmpty(wild.Locations);
        Assert.Contains(wild.Locations, l => l.Id == 14 && l.Name == "Bosque de Novarte" && l.MinLevel == 3 && l.MaxLevel == 4);
        Assert.All(wild.Locations, l => Assert.False(string.IsNullOrWhiteSpace(l.Name)));
    }

    [Fact]
    public void Los_lugares_salen_en_el_idioma_activo()
    {
        var wild = Single(X("en").Methods(Pikachu), ObtainKinds.Wild);

        Assert.Contains(wild.Locations, l => l.Id == 14 && l.Name == "Santalune Forest");
    }

    [Fact]
    public void Skrelp_exclusivo_de_Y_en_X_solo_se_consigue_intercambiando_con_Pokemon_Y_y_no_tiene_metodo_salvaje()
    {
        var methods = X().Methods(Skrelp);

        var trade = Assert.Single(methods);
        Assert.Equal(ObtainKinds.VersionTrade, trade.Kind);
        Assert.Contains("Y", trade.Version);
        Assert.DoesNotContain(methods, m => m.Kind == ObtainKinds.Wild);
    }

    [Fact]
    public void Clauncher_es_exclusivo_de_X_asi_que_en_Y_se_intercambia_con_Pokemon_X()
    {
        var methods = For(GameVersion.Y).Methods(Clauncher);

        Assert.Equal(ObtainKinds.VersionTrade, Assert.Single(methods).Kind);
        Assert.Contains("X", methods[0].Version);
    }

    [Fact]
    public void Un_exclusivo_de_la_version_que_se_juega_no_se_marca_como_intercambio()
    {
        var methods = X().Methods(Clauncher);

        Assert.Contains(methods, m => m.Kind == ObtainKinds.Wild);
        Assert.DoesNotContain(methods, m => m.Kind == ObtainKinds.VersionTrade);
    }

    [Fact]
    public void Dragalge_en_X_evoluciona_de_Skrelp_y_ademas_necesita_intercambio_con_Y()
    {
        var methods = X().Methods(Dragalge);

        Assert.Equal(Skrelp, Single(methods, ObtainKinds.Evolution).FromSpecies);
        Assert.Contains(methods, m => m.Kind == ObtainKinds.VersionTrade);
    }

    [Theory]
    [InlineData(GameVersion.SN)]
    [InlineData(GameVersion.MN)]
    [InlineData(GameVersion.US)]
    [InlineData(GameVersion.UM)]
    public void Magearna_solo_tiene_regalos_misteriosos_y_un_estatico_en_un_lugar_de_evento_y_es_solo_de_evento(GameVersion version)
    {
        // Besides its mystery gifts, PKHeX has a static encounter for Magearna at a pseudo-location (an event
        // distribution, not a place): it must not show up as a gift of the game.
        var methods = For(version).Methods(Magearna);

        Assert.Equal(ObtainKinds.EventOnly, Assert.Single(methods).Kind);
        Assert.DoesNotContain(methods, m => m.Kind == ObtainKinds.Gift);
    }

    [Fact]
    public void Un_inicial_de_otra_region_cuyo_ultimo_estadio_se_regala_en_Ultrasol_se_puede_criar_desde_ese_estadio()
    {
        var breeding = Single(For(GameVersion.US).Methods(Chespin), ObtainKinds.Breeding);

        Assert.Equal(652, breeding.FromSpecies);
    }

    [Fact]
    public void Mew_en_X_solo_se_consigue_por_evento()
    {
        Assert.Equal(ObtainKinds.EventOnly, Assert.Single(X().Methods(151)).Kind);
    }

    [Fact]
    public void Raichu_en_X_se_consigue_evolucionando_a_Pikachu_y_no_lleva_mas_metodo_que_ese()
    {
        var methods = X("en").Methods(Raichu);

        var evolution = Assert.Single(methods);
        Assert.Equal(ObtainKinds.Evolution, evolution.Kind);
        Assert.Equal(Pikachu, evolution.FromSpecies);
        Assert.Equal("Pikachu", evolution.FromSpeciesName);
    }

    [Fact]
    public void Pichu_en_X_se_consigue_criando_a_partir_de_Pikachu()
    {
        var breeding = Single(X().Methods(Pichu), ObtainKinds.Breeding);

        Assert.Equal(Pikachu, breeding.FromSpecies);
    }

    [Fact]
    public void Un_inicial_regalado_en_X_tiene_regalo_o_estatico_con_su_lugar_y_intercambio_en_el_juego()
    {
        var methods = X().Methods(Chespin);

        var gift = Single(methods, ObtainKinds.Gift);
        Assert.Contains(gift.Locations, l => l.Id == 10 && l.Name.Length > 0);
        var trade = Single(methods, ObtainKinds.Trade);
        Assert.All(trade.Locations, l => Assert.False(string.IsNullOrWhiteSpace(l.Name)));
    }

    [Fact]
    public void Bulbasaur_en_X_es_un_regalo_y_se_puede_criar_a_si_mismo()
    {
        var methods = X().Methods(Bulbasaur);

        Assert.Contains(methods, m => m.Kind == ObtainKinds.Gift);
        Assert.Equal(Bulbasaur, Single(methods, ObtainKinds.Breeding).FromSpecies);
    }

    [Fact]
    public void Una_especie_sin_ningun_encuentro_ni_en_la_otra_version_no_esta_disponible()
    {
        var methods = X().Methods(Rattata);

        Assert.Equal(ObtainKinds.Unavailable, Assert.Single(methods).Kind);
    }

    [Fact]
    public void Una_evolucion_de_una_especie_no_disponible_en_la_version_tampoco_esta_disponible()
    {
        // Rattata is not obtainable in X, so "evolves from Rattata" would send the player nowhere.
        var methods = X().Methods(Raticate);

        Assert.Equal(ObtainKinds.Unavailable, Assert.Single(methods).Kind);
    }

    [Theory]
    [InlineData(GameVersion.X)]
    [InlineData(GameVersion.OR)]
    [InlineData(GameVersion.SN)]
    [InlineData(GameVersion.US)]
    public void Todas_las_especies_del_juego_tienen_al_menos_un_metodo_y_Sin_disponibilidad_solo_si_no_hay_otro(GameVersion version)
    {
        var sav = BlankSaveFile.Get(version, "Tester", LanguageID.Spanish);
        var finder = For(sav);
        for (var species = 1; species <= sav.MaxSpeciesID; species++)
        {
            if (!sav.Personal.IsPresentInGame((ushort)species, 0))
                continue;
            var methods = finder.Methods(species);
            Assert.NotEmpty(methods);
            if (methods.Any(m => m.Kind == ObtainKinds.Unavailable))
                Assert.Single(methods);
            if (methods.Any(m => m.Kind == ObtainKinds.EventOnly))
                Assert.Single(methods);
            if (methods.Any(m => m.Kind is ObtainKinds.Wild or ObtainKinds.Gift or ObtainKinds.Trade))
                Assert.DoesNotContain(methods, m => m.Kind == ObtainKinds.VersionTrade);
        }
    }
}
