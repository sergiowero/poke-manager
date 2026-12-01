using PKHeX.Core;
using PokeManager.Core.Battle;
using PokeManager.Core.Saves;

namespace PokeManager.Tests;

public sealed class BattleTests : IDisposable
{
    private const int Snorlax = 143, Dragonair = 148, Dragonite = 149;
    private const int Bulbasaur = 1, Squirtle = 7, Charizard = 6, Pikachu = 25, Rotom = 479;
    private const int Charmander = 4, Charmeleon = 5, Pichu = 172, Raichu = 26, Vulpix = 37, Ninetales = 38, Tauros = 128;
    private const int Eevee = 133, Vaporeon = 134, Jolteon = 135, Flareon = 136, Espeon = 196, Umbreon = 197, Leafeon = 470, Glaceon = 471, Sylveon = 700;
    private const int AlolanForm = 1;
    private const int Tackle = 33, Growl = 45, TailWhip = 39, Surf = 57, Thunderbolt = 85, RazorLeaf = 75, WaterGun = 55, BodySlam = 34;

    private readonly FakeAzahar _azahar = new();

    public void Dispose() => _azahar.Dispose();

    private SaveSession OpenUltraSun() => SaveSession.Open(_azahar.AddGame(GameVersion.US));

    private static void AddToParty(SaveSession session, int slot, int species, int[] moves, string? nickname = null, bool egg = false) =>
        session.Update(SlotRef.InParty(slot), new PokemonEdit { Species = species, Level = 50, Moves = moves, Nickname = nickname, IsEgg = egg ? true : null });

    // ----- Type chart --------------------------------------------------------------------------

    [Fact]
    public void Gen6_chart_multiplies_both_defending_types()
    {
        var chart = TypeChart.ForGeneration(7);

        Assert.Equal(0, chart.Effectiveness(TypeChart.Ground, [TypeChart.Electric, TypeChart.Flying]));
        Assert.Equal(4, chart.Effectiveness(TypeChart.Water, [TypeChart.Fire, TypeChart.Ground]));
        Assert.Equal(4, chart.Effectiveness(TypeChart.Fire, [TypeChart.Grass, TypeChart.Bug]));
        Assert.Equal(0, chart.Effectiveness(TypeChart.Dragon, [TypeChart.Fairy]));
        Assert.Equal(1, chart.Effectiveness(TypeChart.Normal, [TypeChart.Normal]));
    }

    [Fact]
    public void Defensive_profile_of_a_dual_type_multiplies_every_attacking_type_of_the_generation()
    {
        var profile = TypeChart.ForGeneration(7).DefensiveProfile([TypeChart.Fire, TypeChart.Flying]);

        Assert.Equal(18, profile.Count);
        Assert.Equal(4, profile[TypeChart.Rock]);
        Assert.Equal(2, profile[TypeChart.Water]);
        Assert.Equal(2, profile[TypeChart.Electric]);
        Assert.Equal(0, profile[TypeChart.Ground]);
        Assert.Equal(0.25, profile[TypeChart.Grass]);
        Assert.Equal(0.25, profile[TypeChart.Bug]);
        Assert.Equal(0.5, profile[TypeChart.Fairy]);
        Assert.Equal(1, profile[TypeChart.Normal]);
    }

    [Fact]
    public void Defensive_profile_of_a_single_type_uses_its_own_multipliers()
    {
        var profile = TypeChart.ForGeneration(7).DefensiveProfile([TypeChart.Normal]);

        Assert.Equal(2, profile[TypeChart.Fighting]);
        Assert.Equal(0, profile[TypeChart.Ghost]);
        Assert.Equal(1, profile[TypeChart.Fire]);
    }

    [Fact]
    public void Classic_defensive_profile_has_no_fairy_and_keeps_dragon_and_ice_super_effective_on_dragon()
    {
        var profile = TypeChart.ForGeneration(5).DefensiveProfile([TypeChart.Dragon]);

        Assert.Equal(17, profile.Count);
        Assert.DoesNotContain(TypeChart.Fairy, profile.Keys);
        Assert.Equal(2, profile[TypeChart.Dragon]);
        Assert.Equal(2, profile[TypeChart.Ice]);
    }

    [Fact]
    public void Attacking_types_of_a_generation_exclude_fairy_before_gen6()
    {
        Assert.Contains(TypeChart.Fairy, TypeChart.ForGeneration(6).AttackingTypes);
        Assert.DoesNotContain(TypeChart.Fairy, TypeChart.ForGeneration(4).AttackingTypes);
        Assert.Equal(17, TypeChart.ForGeneration(4).AttackingTypes.Count);
    }

    // ----- Matchup tiers -----------------------------------------------------------------------

    private static MatchupResult Evaluate(int[] targetTypes, int[] memberTypes, int move) =>
        new MatchupCalculator(TypeChart.Modern6).Evaluate(
            targetTypes, memberTypes, [new KnownMove(move, TypeOf(move), MoveData.Get(move))]);

    private static int TypeOf(int move) => move switch
    {
        BodySlam => TypeChart.Normal,
        Tackle => TypeChart.Normal,
        Surf => TypeChart.Water,
        _ => throw new ArgumentOutOfRangeException(nameof(move)),
    };

    [Fact]
    public void A_neutral_hit_against_a_target_that_cannot_exploit_the_member_is_neutral()
    {
        var result = Evaluate([TypeChart.Normal], [TypeChart.Normal], Tackle);

        Assert.Equal(1, result.Best!.Effectiveness);
        Assert.Equal(1, result.DefenseFactor);
        Assert.Equal(MatchupTier.Neutral, result.Tier);
    }

    [Fact]
    public void A_neutral_hit_against_a_target_that_is_super_effective_on_the_member_is_unfavorable()
    {
        // Fire/Flying hits a Grass member for x2 while the member's Normal move is only neutral.
        var result = Evaluate([TypeChart.Fire, TypeChart.Flying], [TypeChart.Grass], BodySlam);

        Assert.Equal(1, result.Best!.Effectiveness);
        Assert.Equal(2, result.DefenseFactor);
        Assert.Equal(MatchupTier.Unfavorable, result.Tier);
    }

    [Fact]
    public void A_super_effective_hit_keeps_the_member_neutral_when_the_target_is_also_super_effective_on_it()
    {
        // Ground/Fighting hits a Rock member for x2, but Surf is x2 on Ground/Fighting too.
        var result = Evaluate([TypeChart.Ground, TypeChart.Fighting], [TypeChart.Rock], Surf);

        Assert.Equal(2, result.Best!.Effectiveness);
        Assert.Equal(2, result.DefenseFactor);
        Assert.Equal(MatchupTier.Neutral, result.Tier);
    }

    [Fact]
    public void Virtual_console_saves_use_the_classic_chart_without_fairy()
    {
        var chart = TypeChart.ForGeneration(2);

        Assert.Equal(2, chart.Effectiveness(TypeChart.Dragon, [TypeChart.Dragon]));
        Assert.Equal(1, chart.Effectiveness(TypeChart.Dragon, [TypeChart.Fairy]));
        Assert.Equal(0.5, chart.Effectiveness(TypeChart.Ghost, [TypeChart.Steel]));
        Assert.Equal(1, TypeChart.ForGeneration(7).Effectiveness(TypeChart.Ghost, [TypeChart.Steel]));
    }

    // ----- Move data ---------------------------------------------------------------------------

    [Theory]
    [InlineData(Tackle, 40, MoveCategory.Physical)]
    [InlineData(Surf, 90, MoveCategory.Special)]
    [InlineData(Thunderbolt, 90, MoveCategory.Special)]
    [InlineData(Growl, 0, MoveCategory.Status)]
    public void Embedded_move_data_matches_the_official_values(int move, int power, MoveCategory category)
    {
        var stats = MoveData.Get(move);

        Assert.Equal(power, stats.Power);
        Assert.Equal(category, stats.Category);
    }

    [Theory]
    [InlineData(33, MoveCategory.Physical, 40, 100)]   // Placaje
    [InlineData(129, MoveCategory.Special, 60, null)]  // Rapidez nunca falla
    [InlineData(95, MoveCategory.Status, 0, 60)]       // Hipnosis
    [InlineData(99999, MoveCategory.Status, 0, null)]  // id desconocido
    public void Move_data_exposes_category_power_and_accuracy(int move, MoveCategory category, int power, int? accuracy)
    {
        var stats = MoveData.Get(move);

        Assert.Equal(category, stats.Category);
        Assert.Equal(power, stats.Power);
        Assert.Equal(accuracy, stats.Accuracy);
    }

    // ----- Stat ranges ---------------------------------------------------------------------------

    [Fact]
    public void Pikachu_at_level_50_has_its_types_base_stats_and_ordered_ranges()
    {
        var target = OpenUltraSun().GetMatchup(Pikachu, 0, 50).Target;

        Assert.Equal([12], target.Types.Select(t => t.Id));
        Assert.Equal("Eléctrico", target.Types[0].Name);
        Assert.Equal([35, 55, 40, 50, 50, 90], target.BaseStats);
        Assert.Equal(6, target.StatRanges.Count);
        Assert.All(target.StatRanges, r => Assert.True(r.Min <= r.Max));
        Assert.Equal(new StatRangeDto(95, 142), target.StatRanges[0]);
        Assert.Equal(new StatRangeDto(54, 117), target.StatRanges[1]);
    }

    [Fact]
    public void Stat_ranges_grow_with_the_level_and_the_level_is_clamped()
    {
        var session = OpenUltraSun();

        var low = session.GetMatchup(Pikachu, 0, 1).Target;
        var high = session.GetMatchup(Pikachu, 0, 100).Target;

        for (var i = 0; i < 6; i++)
        {
            Assert.True(low.StatRanges[i].Max < high.StatRanges[i].Min || low.StatRanges[i].Max < high.StatRanges[i].Max);
            Assert.True(low.StatRanges[i].Min < high.StatRanges[i].Min);
        }
        Assert.Equal(1, session.GetMatchup(Pikachu, 0, 0).Target.Level);
        Assert.Equal(low.StatRanges, session.GetMatchup(Pikachu, 0, 0).Target.StatRanges);
        Assert.Equal(100, session.GetMatchup(Pikachu, 0, 150).Target.Level);
        Assert.Equal(high.StatRanges, session.GetMatchup(Pikachu, 0, 150).Target.StatRanges);
    }

    [Fact]
    public void A_form_changes_types_and_stats()
    {
        var session = OpenUltraSun();

        var normal = session.GetMatchup(Rotom, 0, 50).Target;
        var wash = session.GetMatchup(Rotom, 2, 50).Target;

        Assert.True(normal.Forms.Count > 1);
        Assert.Equal(2, wash.Form);
        Assert.Equal([12, 7], normal.Types.Select(t => t.Id));
        Assert.Equal([12, 10], wash.Types.Select(t => t.Id));
        Assert.NotEqual(normal.BaseStats, wash.BaseStats);
    }

    // ----- Ranking -------------------------------------------------------------------------------

    [Fact]
    public void Water_member_beats_a_grass_member_against_charizard()
    {
        var session = OpenUltraSun();
        AddToParty(session, 0, Bulbasaur, [RazorLeaf, Growl, 0, 0]);
        AddToParty(session, 1, Squirtle, [Surf, Growl, 0, 0]);

        var ranking = session.GetMatchup(Charizard, 0, 50).Ranking;

        Assert.Equal([Squirtle, Bulbasaur], ranking.Select(r => r.Species));
        var water = ranking[0];
        Assert.Equal(MatchupTier.Favorable, water.Tier);
        Assert.Equal(Surf, water.BestMove!.Move);
        Assert.Equal(2, water.BestMove.Effectiveness);
        Assert.Equal(MatchupTier.Unfavorable, ranking[1].Tier);
    }

    [Fact]
    public void A_party_member_in_an_alternate_form_carries_its_form_name_and_a_default_form_carries_none()
    {
        var session = OpenUltraSun();
        session.Update(SlotRef.InParty(0), new PokemonEdit { Species = Vulpix, Form = AlolanForm, Level = 50, Moves = [Tackle, 0, 0, 0] });
        AddToParty(session, 1, Bulbasaur, [Tackle, 0, 0, 0]);

        var ranking = session.GetMatchup(Charizard, 0, 50).Ranking;

        Assert.False(string.IsNullOrEmpty(Assert.Single(ranking, r => r.Species == Vulpix).FormName));
        Assert.Equal("", Assert.Single(ranking, r => r.Species == Bulbasaur).FormName);
    }

    [Fact]
    public void The_defensive_profile_of_a_dual_type_target_lists_its_weaknesses_resistances_and_immunities()
    {
        var defenses = OpenUltraSun().GetMatchup(Charizard, 0, 50).Target.Defenses;

        double Of(int type) => Assert.Single(defenses, d => d.Type == type).Multiplier;
        Assert.Equal(4, Of(TypeChart.Rock));
        Assert.Equal(2, Of(TypeChart.Water));
        Assert.Equal(2, Of(TypeChart.Electric));
        Assert.All([TypeChart.Fire, TypeChart.Fighting, TypeChart.Steel, TypeChart.Fairy], t => Assert.Equal(0.5, Of(t)));
        Assert.All([TypeChart.Grass, TypeChart.Bug], t => Assert.Equal(0.25, Of(t)));
        Assert.Equal(0, Of(TypeChart.Ground));
        Assert.Equal("Roca", defenses.Single(d => d.Type == TypeChart.Rock).Name);
    }

    [Fact]
    public void The_defensive_profile_leaves_out_neutral_types_and_lists_each_type_once()
    {
        var defenses = OpenUltraSun().GetMatchup(Snorlax, 0, 50).Target.Defenses;

        Assert.DoesNotContain(defenses, d => d.Multiplier == 1);
        Assert.Equal(defenses.Count, defenses.Select(d => d.Type).Distinct().Count());
        Assert.Equal([(TypeChart.Fighting, 2d), (TypeChart.Ghost, 0d)], defenses.Select(d => (d.Type, d.Multiplier)).ToArray());
    }

    [Fact]
    public void The_defensive_profile_of_a_gen4_save_has_no_fairy_and_dragon_is_weak_to_dragon_and_ice()
    {
        var sav = BlankSaveFile.Get(GameVersion.D, "Tester", LanguageID.Spanish);
        var session = SaveSession.FromSaveFile(sav, Path.Combine(_azahar.Root, "gen4-defenses.sav"));

        var defenses = session.GetMatchup(Dragonite, 0, 50).Target.Defenses;
        var dragon = session.GetMatchup(Dragonair, 0, 50).Target.Defenses;

        Assert.DoesNotContain(defenses, d => d.Type == TypeChart.Fairy);
        Assert.DoesNotContain(dragon, d => d.Type == TypeChart.Fairy);
        Assert.Equal(2, Assert.Single(dragon, d => d.Type == TypeChart.Dragon).Multiplier);
        Assert.Equal(2, Assert.Single(dragon, d => d.Type == TypeChart.Ice).Multiplier);
    }

    [Fact]
    public void Computing_the_defensive_profile_does_not_dirty_the_save()
    {
        var session = OpenUltraSun();

        session.GetMatchup(Charizard, 0, 50);

        Assert.False(session.Dirty);
    }

    [Fact]
    public void A_gen4_save_ranks_with_the_classic_chart_where_ghost_is_resisted_by_steel()
    {
        const int Gastly = 92, Registeel = 379, ShadowBall = 247;
        var sav = BlankSaveFile.Get(GameVersion.D, "Tester", LanguageID.Spanish);
        var session = SaveSession.FromSaveFile(sav, Path.Combine(_azahar.Root, "gen4.sav"));
        AddToParty(session, 0, Gastly, [ShadowBall, 0, 0, 0]);

        var best = Assert.Single(session.GetMatchup(Registeel, 0, 50).Ranking).BestMove!;

        Assert.Equal(ShadowBall, best.Move);
        Assert.Equal(0.5, best.Effectiveness);
    }

    [Fact]
    public void A_gen7_save_ranks_with_the_modern_chart_where_ghost_is_neutral_against_steel()
    {
        const int Gastly = 92, Registeel = 379, ShadowBall = 247;
        var session = OpenUltraSun();
        AddToParty(session, 0, Gastly, [ShadowBall, 0, 0, 0]);

        var best = Assert.Single(session.GetMatchup(Registeel, 0, 50).Ranking).BestMove!;

        Assert.Equal(1, best.Effectiveness);
    }

    [Fact]
    public void Each_entry_carries_the_real_stats_of_the_member_in_the_order_of_its_sheet_without_marking_the_save_dirty()
    {
        var session = OpenUltraSun();
        AddToParty(session, 0, Squirtle, [Surf, Growl, 0, 0]);
        var dirtyBefore = session.Dirty;

        var entry = Assert.Single(session.GetMatchup(Pikachu, 0, 50).Ranking);

        Assert.Equal(6, entry.Stats.Count);
        Assert.Equal(session.GetPokemon(SlotRef.InParty(0)).Stats, entry.Stats);
        Assert.Equal(dirtyBefore, session.Dirty);
    }

    [Fact]
    public void A_member_with_only_status_moves_has_no_best_move_and_is_unfavorable()
    {
        var session = OpenUltraSun();
        AddToParty(session, 0, Squirtle, [Growl, TailWhip, 0, 0]);

        var entry = Assert.Single(session.GetMatchup(Pikachu, 0, 50).Ranking);

        Assert.Equal(0, entry.OffenseScore);
        Assert.Null(entry.BestMove);
        Assert.Equal(MatchupTier.Unfavorable, entry.Tier);
    }

    [Fact]
    public void Best_move_maximizes_power_times_stab_times_effectiveness()
    {
        var session = OpenUltraSun();
        AddToParty(session, 0, Squirtle, [Tackle, WaterGun, 0, 0]);
        AddToParty(session, 1, Squirtle, [WaterGun, BodySlam, 0, 0]);

        var ranking = session.GetMatchup(Pikachu, 0, 50).Ranking;

        // Same power: the STAB move wins (40 × 1.5 = 60 against 40).
        Assert.Equal(WaterGun, ranking.Single(r => r.Slot == 0).BestMove!.Move);
        Assert.True(ranking.Single(r => r.Slot == 0).BestMove!.Stab);
        // Body Slam (85) outweighs Water Gun with STAB (60) at equal effectiveness.
        Assert.Equal(BodySlam, ranking.Single(r => r.Slot == 1).BestMove!.Move);
    }

    [Fact]
    public void Equal_scores_keep_party_slot_order()
    {
        var session = OpenUltraSun();
        AddToParty(session, 0, Squirtle, [Tackle, 0, 0, 0], "Primero");
        AddToParty(session, 1, Squirtle, [Tackle, 0, 0, 0], "Segundo");
        AddToParty(session, 2, Squirtle, [Tackle, 0, 0, 0], "Tercero");

        var ranking = session.GetMatchup(Pikachu, 0, 50).Ranking;

        Assert.Equal(["Primero", "Segundo", "Tercero"], ranking.Select(r => r.Nickname));
    }

    [Fact]
    public void Eggs_are_not_ranked()
    {
        var session = OpenUltraSun();
        AddToParty(session, 0, Squirtle, [Surf, 0, 0, 0]);
        AddToParty(session, 1, Bulbasaur, [RazorLeaf, 0, 0, 0], egg: true);

        var ranking = session.GetMatchup(Charizard, 0, 50).Ranking;

        Assert.Equal([Squirtle], ranking.Select(r => r.Species));
    }

    [Fact]
    public void An_empty_party_returns_the_target_with_an_empty_ranking()
    {
        var session = OpenUltraSun();
        Assert.Equal(0, session.GetInfo().PartyCount);

        var matchup = session.GetMatchup(Pikachu, 0, 50);

        Assert.Equal(Pikachu, matchup.Target.Species);
        Assert.Empty(matchup.Ranking);
    }

    [Fact]
    public void Requesting_a_matchup_does_not_modify_the_save()
    {
        var session = OpenUltraSun();

        session.GetMatchup(Pikachu, 0, 50);

        Assert.False(session.Dirty);
        Assert.False(session.GetInfo().Dirty);
    }

    // ----- Evolution family --------------------------------------------------------------------

    private static List<List<(int Species, int Form)>> Stages(MatchupTarget target) =>
        [.. target.Family.Select(stage => stage.Members.Select(m => (m.Species, m.Form)).ToList())];

    [Fact]
    public void Eevee_family_has_the_root_and_all_eight_branches()
    {
        var family = OpenUltraSun().GetMatchup(Eevee, 0, 50).Target.Family;

        Assert.Equal([0, 1], family.Select(s => s.Stage));
        Assert.Equal([Eevee], family[0].Members.Select(m => m.Species));
        Assert.Equal(
            new[] { Vaporeon, Jolteon, Flareon, Espeon, Umbreon, Leafeon, Glaceon, Sylveon }.Order(),
            family[1].Members.Select(m => m.Species).Order());
        Assert.Equal("Eevee", family[0].Members[0].SpeciesName);
        Assert.False(string.IsNullOrEmpty(family[1].Members[0].SpriteKey));
    }

    [Fact]
    public void Querying_a_branch_returns_the_same_family_as_its_root_with_the_member_once()
    {
        var session = OpenUltraSun();

        var fromEevee = Stages(session.GetMatchup(Eevee, 0, 50).Target);
        var fromUmbreon = Stages(session.GetMatchup(Umbreon, 0, 50).Target);

        Assert.Equal(fromEevee, fromUmbreon);
        Assert.Single(fromUmbreon.SelectMany(s => s), m => m.Species == Umbreon);
        Assert.Equal(9, fromUmbreon.SelectMany(s => s).Count());
    }

    [Fact]
    public void A_middle_evolution_lists_the_whole_line_in_order()
    {
        var family = OpenUltraSun().GetMatchup(Charmeleon, 0, 50).Target.Family;

        Assert.Equal([[Charmander], [Charmeleon], [Charizard]], family.Select(s => s.Members.Select(m => m.Species).ToList()));
        Assert.Equal([0, 1, 2], family.Select(s => s.Stage));
    }

    [Fact]
    public void Pikachu_family_includes_Pichu_before_and_Raichu_after()
    {
        var stages = Stages(OpenUltraSun().GetMatchup(Pikachu, 0, 50).Target);

        Assert.Equal(3, stages.Count);
        Assert.Equal([Pichu], stages[0].Select(m => m.Species));
        Assert.Equal([Pikachu], stages[1].Select(m => m.Species));
        Assert.Contains((Raichu, 0), stages[2]);
        Assert.All(stages[2], m => Assert.Equal(Raichu, m.Species));
    }

    [Fact]
    public void A_species_without_evolutions_is_a_family_of_one()
    {
        var family = OpenUltraSun().GetMatchup(Tauros, 0, 50).Target.Family;

        var stage = Assert.Single(family);
        Assert.Equal(0, stage.Stage);
        var member = Assert.Single(stage.Members);
        Assert.Equal(Tauros, member.Species);
    }

    [Fact]
    public void Regional_forms_follow_their_own_line()
    {
        var stages = Stages(OpenUltraSun().GetMatchup(Vulpix, AlolanForm, 50).Target);

        Assert.Equal([[(Vulpix, AlolanForm)], [(Ninetales, AlolanForm)]], stages);
    }

    [Fact]
    public void The_family_only_has_species_present_in_the_game()
    {
        var gen1 = SaveSession.FromSaveFile(BlankSaveFile.Get(GameVersion.RD, "Tester", LanguageID.English), Path.Combine(_azahar.Root, "red.sav"));

        var species = gen1.GetMatchup(Eevee, 0, 50).Target.Family.SelectMany(s => s.Members).Select(m => m.Species).ToList();

        Assert.Equal(new[] { Eevee, Vaporeon, Jolteon, Flareon }.Order(), species.Order());
        Assert.DoesNotContain(Sylveon, species);
        Assert.DoesNotContain(Leafeon, species);
        Assert.DoesNotContain(Glaceon, species);
    }

    [Fact]
    public void Requesting_the_family_does_not_modify_the_save()
    {
        var session = OpenUltraSun();

        session.GetMatchup(Eevee, 0, 50);

        Assert.False(session.Dirty);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-3)]
    [InlineData(5000)]
    public void Species_that_are_not_in_the_game_are_rejected(int species)
    {
        var error = Assert.Throws<SaveSessionException>(() => OpenUltraSun().GetMatchup(species, 0, 50));

        Assert.Contains("especie", error.Message);
    }
}
