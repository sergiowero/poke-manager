using PKHeX.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Battle;
using PokeManager.Core.Pokedex;
using PokeManager.Core.Saves;

namespace PokeManager.Tests;

/// <summary>The Pokédex of an open save: the list of the game's species and the detail of one. Read-only.</summary>
public sealed class PokedexSessionTests : IDisposable
{
    private const int Pikachu = 25, Raichu = 26, Skrelp = 690, Rowlet = 722, Lugia = 249;
    private const string XTitle = "0004000000055d00", SunTitle = "0004000000164800";

    private readonly FakeAzahar _azahar = new();

    public void Dispose() => _azahar.Dispose();

    private SaveSession Open(GameVersion version, string titleId, string? language = null) =>
        SaveSession.Open(_azahar.AddGame(version, titleId), language);

    private SaveSession UltraSun(string? language = null) => Open(GameVersion.US, FakeAzahar.UltraSunTitle, language);

    private SaveSession X(string? language = null) => Open(GameVersion.X, XTitle, language);

    private SaveSession Sun(string? language = null) => Open(GameVersion.SN, SunTitle, language);

    // ----- List -------------------------------------------------------------------------------

    [Fact]
    public void Ultrasol_lista_solo_las_especies_del_juego_ordenadas_por_el_numero_del_Pokedex_de_Alola()
    {
        var dex = UltraSun().GetPokedex();

        Assert.Equal("updated-alola", dex.MainDex);
        var numbered = dex.Entries.TakeWhile(e => e.RegionalNumber is not null).ToList();
        Assert.Equal(403, numbered.Count);
        Assert.Equal(Enumerable.Range(1, 403), numbered.Select(e => e.RegionalNumber!.Value));
        Assert.Equal(Rowlet, numbered[0].Species);
        Assert.Equal(807, dex.Entries.Count);
        Assert.Equal(dex.Entries.Count, dex.Entries.Select(e => e.Species).Distinct().Count());
        Assert.All(dex.Entries.Skip(403), e => Assert.Null(e.RegionalNumber));
        Assert.Equal(dex.Entries.Skip(403).Select(e => e.Species).Order(), dex.Entries.Skip(403).Select(e => e.Species));
    }

    [Fact]
    public void Cada_entrada_trae_numero_nacional_nombre_sprite_tipos_y_region_de_origen()
    {
        var dex = UltraSun("es").GetPokedex();

        var pikachu = Assert.Single(dex.Entries, e => e.Species == Pikachu);
        Assert.Equal(32, pikachu.RegionalNumber);
        Assert.Equal("Pikachu", pikachu.Name);
        Assert.Equal("pikachu", pikachu.SpriteKey);
        Assert.Equal(["Eléctrico"], pikachu.Types.Select(t => t.Name));
        Assert.Equal("kanto", pikachu.Region);
        Assert.Equal("Kanto", pikachu.RegionName);
        Assert.NotEmpty(pikachu.Obtain);
        Assert.Equal("alola", Assert.Single(dex.Entries, e => e.Species == Rowlet).Region);
        Assert.Equal(["Planta", "Volador"], dex.Entries.First(e => e.Species == Rowlet).Types.Select(t => t.Name));
    }

    [Fact]
    public void La_lista_de_Pokedex_del_juego_trae_los_regionales_y_el_nacional_con_su_cantidad_y_sus_nombres()
    {
        var dexes = UltraSun("es").GetPokedex().Dexes;

        Assert.Equal(["updated-alola", "updated-melemele", "updated-akala", "updated-ulaula", "updated-poni", "national"], dexes.Select(d => d.Id));
        var alola = dexes[0];
        Assert.True(alola.Main);
        Assert.Equal("Alola", alola.Name);
        Assert.Equal(403, alola.Count);
        var national = dexes[^1];
        Assert.False(national.Main);
        Assert.Equal("Pokédex Nacional", national.Name);
        Assert.Equal(807, national.Count);
        Assert.Equal(7, UltraSun("en").GetPokedex().Regions.Count);
    }

    [Fact]
    public void X_usa_Kalos_Central_como_Pokedex_principal_y_Rubi_Omega_el_de_Hoenn_actualizado()
    {
        Assert.Equal(["kalos-central", "kalos-coastal", "kalos-mountain", "national"], X().GetPokedex().Dexes.Select(d => d.Id));
        Assert.Equal("updated-hoenn", Open(GameVersion.OR, "000400000011c400").GetPokedex().MainDex);
    }

    [Fact]
    public void En_X_el_Pokedex_nacional_tiene_todas_las_especies_del_juego_y_Bulbasaur_va_antes_que_Chikorita_con_su_numero_nacional()
    {
        var dex = X().GetPokedex();

        Assert.Equal(721, dex.Dexes[^1].Count);
        var nationalOrder = dex.Entries.OrderBy(e => e.Species).ToList();
        Assert.Equal(1, nationalOrder[0].Species);
        Assert.True(nationalOrder.FindIndex(e => e.Species == 1) < nationalOrder.FindIndex(e => e.Species == 152));
        Assert.Equal(Enumerable.Range(1, 721), nationalOrder.Select(e => e.Species));
    }

    [Fact]
    public void Una_entrada_de_Sol_sin_numero_regional_sigue_listada_con_sus_metodos_de_obtencion()
    {
        var dex = Sun().GetPokedex();

        var lugia = Assert.Single(dex.Entries, e => e.Species == Lugia);
        Assert.Null(lugia.RegionalNumber);
        Assert.Equal([ObtainKinds.EventOnly], lugia.Obtain);
    }

    // ----- Caught -----------------------------------------------------------------------------

    private static SAV7 SaveOf(GameVersion version)
    {
        Assert.True(SaveUtil.TryGetSaveFile(FakeAzahar.CreateSave(version), out var sav, "main"));
        return (SAV7)sav!;
    }

    private SaveSession SessionOf(SAV7 sav) => SaveSession.FromSaveFile(sav, Path.Combine(_azahar.Root, "caught.sav"));

    [Fact]
    public void Pikachu_capturado_y_Raichu_solo_visto_salen_con_Caught_true_y_false_y_el_total_cuenta_las_capturadas_del_juego()
    {
        var sav = SaveOf(GameVersion.US);
        sav.Zukan.SetCaught(Pikachu, true);
        sav.Zukan.SetSeen(Raichu, true);
        sav.Zukan.SetCaught(Rowlet, true);

        var dex = SessionOf(sav).GetPokedex();

        Assert.True(dex.Entries.Single(e => e.Species == Pikachu).Caught);
        Assert.False(dex.Entries.Single(e => e.Species == Raichu).Caught);
        Assert.Equal(2, dex.CaughtCount);
        Assert.Equal(dex.CaughtCount, dex.Entries.Count(e => e.Caught));
    }

    [Fact]
    public void Un_save_sin_capturas_no_tiene_ninguna_entrada_capturada()
    {
        var dex = UltraSun().GetPokedex();

        Assert.Equal(0, dex.CaughtCount);
        Assert.All(dex.Entries, e => Assert.False(e.Caught));
    }

    [Fact]
    public void Marcar_una_especie_como_capturada_tras_pedir_la_lista_la_refleja_en_la_siguiente_consulta_sin_marcar_el_save_como_modificado()
    {
        var sav = SaveOf(GameVersion.US);
        var session = SessionOf(sav);
        var before = session.GetPokedex();
        Assert.False(before.Entries.Single(e => e.Species == Pikachu).Caught);

        sav.Zukan.SetCaught(Pikachu, true);
        var after = session.GetPokedex();

        Assert.True(after.Entries.Single(e => e.Species == Pikachu).Caught);
        Assert.Equal(before.CaughtCount + 1, after.CaughtCount);
        Assert.False(session.Dirty);
        Assert.Equal(before.Entries.Select(e => e.Species), after.Entries.Select(e => e.Species));
    }

    [Fact]
    public void Una_edicion_que_anade_un_Pokemon_al_save_lo_marca_capturado_en_la_siguiente_consulta()
    {
        var session = UltraSun();
        Assert.False(session.GetPokedex().Entries.Single(e => e.Species == Pikachu).Caught);

        session.Update(SlotRef.InBox(0, 5), new PokemonEdit { Species = Pikachu });

        Assert.True(session.GetPokedex().Entries.Single(e => e.Species == Pikachu).Caught);
    }

    // ----- Detail -----------------------------------------------------------------------------

    [Fact]
    public void El_detalle_de_Pikachu_en_X_trae_todo_lo_que_se_muestra_en_la_pagina()
    {
        var detail = X("es").GetPokedexDetail(Pikachu)!;

        Assert.Equal(Pikachu, detail.Species);
        Assert.Equal("Pikachu", detail.Name);
        Assert.Equal("pikachu", detail.SpriteKey);
        Assert.Equal(["Eléctrico"], detail.Types.Select(t => t.Name));
        Assert.StartsWith("Mientras duerme", detail.Description);
        Assert.Equal("kanto", detail.Region);
        Assert.Equal(Pikachu, detail.NationalNumber);
        Assert.Equal([35, 55, 40, 50, 50, 90], detail.BaseStats);
        Assert.NotEmpty(detail.Forms);
        Assert.Contains(detail.Obtain, m => m.Kind == ObtainKinds.Wild && m.Locations.Any(l => l.Name == "Bosque de Novarte"));
        Assert.NotNull(detail.Recommendation);
    }

    // ----- Form and level -----------------------------------------------------------------------

    private const int Charizard = 6;

    [Fact]
    public void El_detalle_sin_forma_ni_nivel_es_la_forma_base_a_nivel_50_con_los_rangos_de_la_calculadora_de_combate()
    {
        var detail = X().GetPokedexDetail(Pikachu)!;

        Assert.Equal(0, detail.Form);
        Assert.Equal(50, detail.Level);
        Assert.Equal(
            StatCalculator.Ranges(detail.BaseStats, 50, 6).Select(r => new StatRangeDto(r.Min, r.Max)),
            detail.StatRanges);
        Assert.Equal(6, detail.StatRanges.Count);
    }

    [Theory]
    [InlineData(0, 1)]
    [InlineData(-3, 1)]
    [InlineData(150, 100)]
    [InlineData(75, 75)]
    public void El_nivel_se_limita_entre_1_y_100_y_los_rangos_se_calculan_con_el_nivel_limitado(int requested, int expected)
    {
        var detail = X().GetPokedexDetail(Pikachu, 0, requested)!;

        Assert.Equal(expected, detail.Level);
        Assert.Equal(
            StatCalculator.Ranges(detail.BaseStats, expected, 6).Select(r => new StatRangeDto(r.Min, r.Max)),
            detail.StatRanges);
    }

    [Fact]
    public void Una_megaevolucion_cambia_forma_nombre_sprite_tipos_y_estadisticas_pero_no_la_descripcion_ni_como_conseguirlo()
    {
        var session = X("en");
        var baseForm = session.GetPokedexDetail(Charizard)!;

        var mega = session.GetPokedexDetail(Charizard, 1)!;

        Assert.Equal(1, mega.Form);
        Assert.Contains("X", mega.FormName);
        Assert.NotEqual(baseForm.SpriteKey, mega.SpriteKey);
        Assert.Equal(["Fire", "Dragon"], mega.Types.Select(t => t.Name));
        Assert.Equal([78, 130, 111, 130, 85, 100], mega.BaseStats);
        Assert.Equal(
            StatCalculator.Ranges(mega.BaseStats, 50, 6).Select(r => new StatRangeDto(r.Min, r.Max)),
            mega.StatRanges);
        Assert.Equal(baseForm.Description, mega.Description);
        Assert.Equal(baseForm.Obtain, mega.Obtain);
        Assert.Equal("", baseForm.FormName);
        Assert.Equal(1, Assert.Single(mega.Family.SelectMany(s => s.Members), m => m.Species == Charizard && m.Form == 1).Form);
    }

    [Fact]
    public void The_defenses_of_a_species_are_its_defensive_profile_and_equal_the_one_of_the_battle_target()
    {
        var session = UltraSun("es");

        var defenses = session.GetPokedexDetail(Charizard)!.Defenses;

        double Of(int type) => Assert.Single(defenses, d => d.Type == type).Multiplier;
        Assert.Equal(4, Of(TypeChart.Rock));
        Assert.Equal(2, Of(TypeChart.Water));
        Assert.Equal(2, Of(TypeChart.Electric));
        Assert.Equal(0.5, Of(TypeChart.Fire));
        Assert.Equal(0.25, Of(TypeChart.Bug));
        Assert.Equal(0.25, Of(TypeChart.Grass));
        Assert.Equal(0, Of(TypeChart.Ground));
        Assert.DoesNotContain(defenses, d => d.Multiplier == 1);
        Assert.Equal("Roca", defenses.Single(d => d.Type == TypeChart.Rock).Name);
        Assert.Equal(session.GetMatchup(Charizard, 0, 50).Target.Defenses, defenses);
    }

    [Fact]
    public void The_defenses_of_a_form_with_different_types_are_computed_from_the_types_of_that_form()
    {
        var session = UltraSun();
        var baseForm = session.GetPokedexDetail(Charizard)!;

        var mega = session.GetPokedexDetail(Charizard, 1)!;

        double Of(int type) => Assert.Single(mega.Defenses, d => d.Type == type).Multiplier;
        Assert.Equal([TypeChart.Fire, TypeChart.Dragon], mega.Types.Select(t => t.Id));
        Assert.Equal(2, Of(TypeChart.Dragon));
        Assert.Equal(2, Of(TypeChart.Rock));
        Assert.Equal(2, Of(TypeChart.Ground));
        Assert.NotEqual(baseForm.Defenses, mega.Defenses);
        Assert.Equal(session.GetMatchup(Charizard, 1, 50).Target.Defenses, mega.Defenses);
    }

    [Fact]
    public void Una_forma_que_la_especie_no_tiene_en_el_juego_cae_a_la_forma_base()
    {
        var detail = X().GetPokedexDetail(Pikachu, 99)!;

        Assert.Equal(0, detail.Form);
        Assert.Equal(X().GetPokedexDetail(Pikachu)!.BaseStats, detail.BaseStats);
    }

    [Fact]
    public void Una_forma_inexistente_de_una_especie_con_formas_devuelve_la_base_y_no_la_megaevolucion_ya_cacheada()
    {
        var session = X("en");
        var baseForm = session.GetPokedexDetail(Charizard)!;
        var mega = session.GetPokedexDetail(Charizard, 1)!;

        var missing = session.GetPokedexDetail(Charizard, 99)!;
        var negative = session.GetPokedexDetail(Charizard, -3)!;

        Assert.NotEqual(baseForm.BaseStats, mega.BaseStats);
        foreach (var detail in new[] { missing, negative })
        {
            Assert.Equal(0, detail.Form);
            Assert.Equal(baseForm.FormName, detail.FormName);
            Assert.Equal(baseForm.SpriteKey, detail.SpriteKey);
            Assert.Equal(baseForm.BaseStats, detail.BaseStats);
            Assert.Equal(baseForm.Types.Select(t => t.Name), detail.Types.Select(t => t.Name));
        }
    }

    [Fact]
    public void Pedir_el_mismo_detalle_con_distintos_niveles_devuelve_los_rangos_de_cada_nivel_sin_marcar_la_partida()
    {
        var session = X();

        var low = session.GetPokedexDetail(Pikachu, 0, 10)!;
        var high = session.GetPokedexDetail(Pikachu, 0, 90)!;
        var again = session.GetPokedexDetail(Pikachu, 0, 10)!;

        Assert.Equal(10, low.Level);
        Assert.Equal(90, high.Level);
        Assert.NotEqual(low.StatRanges, high.StatRanges);
        Assert.Equal(low.StatRanges, again.StatRanges);
        Assert.False(session.Dirty);
    }

    [Fact]
    public void El_detalle_en_Sol_lista_el_numero_en_cada_pokedex_regional_que_incluye_a_la_especie_y_omite_los_que_no()
    {
        var numbers = Sun("en").GetPokedexDetail(Rowlet)!.Numbers;

        Assert.Equal(["original-alola", "original-melemele"], numbers.Select(n => n.Dex));
        Assert.Equal([1, 1], numbers.Select(n => n.Number));
        Assert.Equal(["Alola", "Melemele"], numbers.Select(n => n.Name));

        var pikachu = Sun("en").GetPokedexDetail(Pikachu)!.Numbers;
        Assert.Contains(pikachu, n => n.Dex == "original-alola" && n.Number == 25);
        Assert.DoesNotContain(pikachu, n => n.Dex == "original-poni");
    }

    [Fact]
    public void Una_especie_fuera_de_las_pokedex_regionales_del_juego_solo_tiene_numero_nacional()
    {
        var detail = X().GetPokedexDetail(Skrelp)!;

        Assert.Equal(Skrelp, detail.NationalNumber);
        Assert.All(detail.Numbers, n => Assert.StartsWith("kalos", n.Dex));
    }

    [Fact]
    public void Una_especie_ausente_del_juego_o_fuera_de_rango_no_tiene_detalle()
    {
        var session = X();

        Assert.Null(session.GetPokedexDetail(0));
        Assert.Null(session.GetPokedexDetail(-5));
        Assert.Null(session.GetPokedexDetail(722)); // Rowlet is not in X/Y
        Assert.Null(session.GetPokedexDetail(100000));
    }

    [Fact]
    public void El_detalle_cambia_de_idioma_con_la_descripcion_los_nombres_los_tipos_y_los_lugares()
    {
        var session = X("es");
        var es = session.GetPokedexDetail(Pikachu)!;
        session.SetLanguage("en");
        var en = session.GetPokedexDetail(Pikachu)!;

        Assert.Equal(["Electric"], en.Types.Select(t => t.Name));
        Assert.StartsWith("While sleeping", en.Description);
        Assert.NotEqual(es.Description, en.Description);
        Assert.Contains(en.Obtain.SelectMany(m => m.Locations), l => l.Name == "Santalune Forest");
        Assert.Equal("Raichu", session.GetPokedexDetail(Raichu)!.Name);
        Assert.Equal("Pokédex Nacional", UltraSun("es").GetPokedex().Dexes[^1].Name);
        Assert.Equal("National Pokédex", UltraSun("en").GetPokedex().Dexes[^1].Name);
    }

    [Fact]
    public void Tras_cambiar_de_idioma_la_lista_tambien_sale_en_el_nuevo_idioma()
    {
        var session = UltraSun("es");
        Assert.Equal("Eléctrico", session.GetPokedex().Entries.First(e => e.Species == Pikachu).Types[0].Name);

        session.SetLanguage("en");

        Assert.Equal("Electric", session.GetPokedex().Entries.First(e => e.Species == Pikachu).Types[0].Name);
        Assert.Equal("Unova", session.GetPokedex().Entries.First(e => e.Species == 494).RegionName);
    }

    [Fact]
    public void El_detalle_nunca_trae_la_descripcion_vacia()
    {
        var session = UltraSun("en");

        Assert.All(new[] { 1, 25, 150, 722, 807 }, s => Assert.False(string.IsNullOrWhiteSpace(session.GetPokedexDetail(s)!.Description)));
    }

    [Theory]
    [InlineData(GameVersion.RD)]
    [InlineData(GameVersion.D)]
    [InlineData(GameVersion.Pt)]
    public void Una_partida_de_otra_generacion_no_tiene_pokedex_y_lo_dice_en_el_idioma_activo(GameVersion version)
    {
        var sav = BlankSaveFile.Get(version, "Tester", LanguageID.English);
        var session = SaveSession.FromSaveFile(sav, Path.Combine(_azahar.Root, "old.sav"));

        var list = Assert.Throws<SaveSessionException>(() => session.GetPokedex());
        var detail = Assert.Throws<SaveSessionException>(() => session.GetPokedexDetail(25));
        Assert.Equal("pokedex.unsupported", list.Key);
        Assert.Equal("pokedex.unsupported", detail.Key);
        Assert.Contains("Pokédex", list.Localize("es"));
        Assert.NotEqual(list.Localize("es"), list.Localize("en"));
    }

    [Fact]
    public void La_obtencion_de_Raichu_en_X_incluye_evolucion_desde_Pikachu_y_Skrelp_solo_intercambio_con_Y()
    {
        var session = X("en");

        var raichu = session.GetPokedexDetail(Raichu)!.Obtain;
        Assert.Contains(raichu, m => m.Kind == ObtainKinds.Evolution && m.FromSpecies == Pikachu && m.FromSpeciesName == "Pikachu");
        var skrelp = Assert.Single(session.GetPokedexDetail(Skrelp)!.Obtain);
        Assert.Equal(ObtainKinds.VersionTrade, skrelp.Kind);
        Assert.Equal("Y", skrelp.Version);
        Assert.Equal([ObtainKinds.VersionTrade], session.GetPokedex().Entries.First(e => e.Species == Skrelp).Obtain);
    }

    // ----- Recommendation ---------------------------------------------------------------------

    [Fact]
    public void La_recomendacion_de_una_especie_fisica_propone_solo_movimientos_que_aprende_en_el_juego()
    {
        const int machamp = 68;
        var session = UltraSun("es");

        var learnset = session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = machamp }).Learnset;
        var learnable = learnset.LevelUp.Select(m => m.Move).Concat(learnset.Machines.Select(m => m.Move)).ToHashSet();
        var recommendation = session.GetPokedexDetail(machamp)!.Recommendation;

        Assert.Equal(Recommender.PhysicalRole, recommendation.Role);
        Assert.Equal("Firme", recommendation.NatureName);
        Assert.Equal(1, recommendation.UpStat);
        Assert.Equal(3, recommendation.DownStat);
        Assert.InRange(recommendation.Evs.Sum(), 1, 510);
        Assert.All(recommendation.Evs, ev => Assert.InRange(ev, 0, 252));
        Assert.InRange(recommendation.Moves.Count, 1, 4);
        Assert.All(recommendation.Moves, m =>
        {
            Assert.Contains(m.Id, learnable);
            Assert.Equal(PokeManager.Core.Battle.MoveCategory.Physical, m.Category);
            Assert.True(m.Power > 0);
            Assert.NotEmpty(m.TypeName);
        });
        Assert.Contains(recommendation.Moves, m => m.TypeName == "Lucha"); // STAB first
    }

    [Fact]
    public void La_recomendacion_de_una_especie_especial_propone_solo_movimientos_especiales()
    {
        const int alakazam = 65;

        var recommendation = UltraSun("es").GetPokedexDetail(alakazam)!.Recommendation;

        Assert.Equal(Recommender.SpecialRole, recommendation.Role);
        Assert.Equal(3, recommendation.UpStat);
        Assert.Equal(1, recommendation.DownStat);
        Assert.NotEmpty(recommendation.Moves);
        Assert.All(recommendation.Moves, m => Assert.Equal(PokeManager.Core.Battle.MoveCategory.Special, m.Category));
    }

    // ----- Read-only --------------------------------------------------------------------------

    [Fact]
    public void Pedir_la_lista_y_el_detalle_no_marca_la_partida_como_modificada_ni_cambia_sus_bytes()
    {
        var session = UltraSun();
        var before = session.ToBytes();

        session.GetPokedex();
        session.GetPokedexDetail(Pikachu);
        session.GetPokedexDetail(100000);

        Assert.False(session.Dirty);
        Assert.Equal(before, session.ToBytes());
    }

    [Fact]
    public void Dos_peticiones_seguidas_dan_el_mismo_resultado_y_el_detalle_sale_de_la_cache()
    {
        var session = UltraSun();

        Assert.Equal(session.GetPokedex().Entries, session.GetPokedex().Entries);
        var first = session.GetPokedexDetail(Pikachu)!;
        var second = session.GetPokedexDetail(Pikachu)!;
        Assert.Same(first.Recommendation, second.Recommendation);
        Assert.Same(first.Family, second.Family);
    }
}
