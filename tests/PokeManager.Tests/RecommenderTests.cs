using PKHeX.Core;
using PokeManager.Core.Battle;
using PokeManager.Core.Pokedex;

namespace PokeManager.Tests;

/// <summary>The heuristic build suggested for a species: role, nature, EV spread and up to four moves.</summary>
public sealed class RecommenderTests
{
    private const int Normal = 0, Fire = 9, Water = 10, Electric = 12, Ground = 4;

    // HP, Atk, Def, SpA, SpD, Spe
    private static readonly int[] Physical = [80, 120, 70, 50, 60, 90];
    private static readonly int[] Special = [80, 50, 70, 120, 60, 90];

    private static MoveCandidate Move(int id, int type, int power, MoveCategory category, int? accuracy = 100) =>
        new(id, type, new MoveStats(power, category, accuracy));

    [Fact]
    public void Con_mas_Ataque_que_Ataque_Especial_el_rol_es_fisico_y_la_naturaleza_sube_Ataque_y_baja_Ataque_Especial()
    {
        var plan = Recommender.Recommend(Physical, [Normal], []);

        Assert.Equal(Recommender.PhysicalRole, plan.Role);
        Assert.Equal((int)Nature.Adamant, plan.Nature);
        Assert.Equal(1, plan.UpStat);
        Assert.Equal(3, plan.DownStat);
    }

    [Fact]
    public void Con_mas_Ataque_Especial_que_Ataque_el_rol_es_especial_y_la_naturaleza_sube_Ataque_Especial_y_baja_Ataque()
    {
        var plan = Recommender.Recommend(Special, [Normal], []);

        Assert.Equal(Recommender.SpecialRole, plan.Role);
        Assert.Equal((int)Nature.Modest, plan.Nature);
        Assert.Equal(3, plan.UpStat);
        Assert.Equal(1, plan.DownStat);
    }

    [Theory]
    [InlineData(new[] { 80, 120, 70, 50, 60, 90 })]
    [InlineData(new[] { 80, 50, 70, 120, 60, 90 })]
    [InlineData(new[] { 40, 30, 30, 20, 20, 30 })]
    [InlineData(new[] { 255, 10, 10, 135, 135, 20 })]
    public void Los_EV_suman_como_mucho_510_con_como_mucho_252_por_estadistica_y_empujan_la_estadistica_ofensiva(int[] baseStats)
    {
        var plan = Recommender.Recommend(baseStats, [Normal], []);

        Assert.Equal(6, plan.Evs.Count);
        Assert.InRange(plan.Evs.Sum(), 1, 510);
        Assert.All(plan.Evs, ev => Assert.InRange(ev, 0, 252));
        Assert.Equal(252, plan.Evs[plan.UpStat]);
    }

    [Fact]
    public void Un_especie_rapida_reparte_los_EV_entre_ofensiva_y_Velocidad_y_una_lenta_entre_ofensiva_y_PS()
    {
        Assert.Equal(252, Recommender.Recommend([80, 120, 70, 50, 60, 90], [Normal], []).Evs[5]);
        Assert.Equal(252, Recommender.Recommend([80, 120, 70, 50, 60, 30], [Normal], []).Evs[0]);
    }

    [Fact]
    public void Para_un_fisico_propone_solo_movimientos_de_dano_fisicos_con_los_STAB_primero_y_como_mucho_cuatro()
    {
        var moves = new[]
        {
            Move(1, Normal, 40, MoveCategory.Physical),      // STAB, weak
            Move(2, Ground, 100, MoveCategory.Physical),     // no STAB, strong
            Move(3, Normal, 90, MoveCategory.Physical),      // STAB, strong
            Move(4, Normal, 95, MoveCategory.Special),       // wrong category
            Move(5, Normal, 0, MoveCategory.Status),
            Move(6, Fire, 60, MoveCategory.Physical),
            Move(7, Water, 75, MoveCategory.Physical),
            Move(8, Electric, 50, MoveCategory.Physical),
        };

        var plan = Recommender.Recommend(Physical, [Normal], moves);

        Assert.Equal(4, plan.Moves.Count);
        Assert.Equal(3, plan.Moves[0]); // the strongest STAB first
        Assert.DoesNotContain(4, plan.Moves);
        Assert.DoesNotContain(5, plan.Moves);
        Assert.All(plan.Moves, id => Assert.Contains(moves, m => m.Id == id && m.Stats.Category == MoveCategory.Physical));
    }

    [Fact]
    public void Para_un_especial_propone_solo_movimientos_de_dano_especiales()
    {
        var moves = new[]
        {
            Move(1, Electric, 90, MoveCategory.Special),
            Move(2, Normal, 120, MoveCategory.Physical),
            Move(3, Water, 80, MoveCategory.Special),
        };

        var plan = Recommender.Recommend(Special, [Electric], moves);

        Assert.Equal([1, 3], plan.Moves);
    }

    [Fact]
    public void Un_STAB_flojo_supera_a_un_movimiento_sin_STAB_apenas_mas_potente_y_se_ignoran_los_que_dejan_sin_energia_o_se_autodestruyen()
    {
        var moves = new[]
        {
            Move(63, Normal, 150, MoveCategory.Physical),  // Hyper Beam: recharge turn
            Move(153, Normal, 250, MoveCategory.Physical), // Explosion
            Move(10, Normal, 70, MoveCategory.Physical),   // STAB 105
            Move(11, Ground, 100, MoveCategory.Physical),  // no STAB 100
        };

        var plan = Recommender.Recommend(Physical, [Normal], moves);

        Assert.Equal([10, 11], plan.Moves);
    }

    [Fact]
    public void No_repite_movimientos_y_si_faltan_de_su_categoria_deja_huecos_en_lugar_de_proponer_los_de_la_otra()
    {
        var moves = new[]
        {
            Move(1, Normal, 60, MoveCategory.Physical),
            Move(1, Normal, 60, MoveCategory.Physical),
            Move(2, Normal, 80, MoveCategory.Special),
        };

        var plan = Recommender.Recommend(Physical, [Normal], moves);

        Assert.Equal([1], plan.Moves);
    }

    [Fact]
    public void Sin_movimientos_aprendibles_no_propone_ninguno()
    {
        Assert.Empty(Recommender.Recommend(Physical, [Normal], []).Moves);
    }
}
