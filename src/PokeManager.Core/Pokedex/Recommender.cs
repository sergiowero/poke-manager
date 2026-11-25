using PKHeX.Core;
using PokeManager.Core.Battle;

namespace PokeManager.Core.Pokedex;

/// <summary>A move a species can learn, with its type id (the same ids as the species' types) and its battle stats.</summary>
public sealed record MoveCandidate(int Id, int Type, MoveStats Stats);

/// <summary>
/// The suggestion for a species: <see cref="Role"/> is "physical" or "special"; <see cref="Nature"/> raises
/// <see cref="UpStat"/> and lowers <see cref="DownStat"/> (stat indexes: HP, Atk, Def, SpA, SpD, Spe); <see cref="Evs"/> follow the same order.
/// </summary>
public sealed record RecommendationPlan(string Role, int Nature, int UpStat, int DownStat, IReadOnlyList<int> Evs, IReadOnlyList<int> Moves);

/// <summary>
/// A simple, explainable heuristic and not a competitive analysis: it favors the higher of Attack and Special Attack,
/// puts the EVs into that stat plus Speed (or HP for a slow species) and proposes the strongest damaging moves of that
/// category, those of the species' own types (STAB) first. Moves of the other category are never proposed.
/// </summary>
public static class Recommender
{
    public const string PhysicalRole = "physical";
    public const string SpecialRole = "special";
    public const int MaxMoves = 4;

    private const int Hp = 0, Atk = 1, SpA = 3, Spe = 5;
    private const int MaxEvPerStat = 252;
    private const int FastSpeed = 70;
    private const double StabMultiplier = 1.5;

    /// <summary>Moves that cost the user a turn or its life, which make a poor suggestion despite their power.</summary>
    private static readonly HashSet<int> Costly =
    [
        63, 120, 138, 153, 264, 307, 308, 338, 387, 416, 439, 459, 515, 562, 711,
    ];

    /// <param name="baseStats">HP, Atk, Def, SpA, SpD, Spe.</param>
    /// <param name="types">The type ids of the species.</param>
    /// <param name="learnable">The moves the species can learn in the game.</param>
    public static RecommendationPlan Recommend(IReadOnlyList<int> baseStats, IReadOnlyList<int> types, IEnumerable<MoveCandidate> learnable)
    {
        var physical = baseStats[Atk] >= baseStats[SpA];
        var up = physical ? Atk : SpA;
        var down = physical ? SpA : Atk;
        var category = physical ? MoveCategory.Physical : MoveCategory.Special;

        var evs = new int[6];
        evs[up] = MaxEvPerStat;
        var fast = baseStats[Spe] >= FastSpeed;
        evs[fast ? Spe : Hp] = MaxEvPerStat;
        evs[fast ? Hp : Spe] = 510 - 2 * MaxEvPerStat;

        return new RecommendationPlan(
            physical ? PhysicalRole : SpecialRole,
            (int)(physical ? Nature.Adamant : Nature.Modest),
            up, down, evs,
            ChooseMoves(types, category, learnable));
    }

    private static List<int> ChooseMoves(IReadOnlyList<int> types, MoveCategory category, IEnumerable<MoveCandidate> learnable)
    {
        return [.. learnable
            .Where(m => m.Stats.Category == category && m.Stats.IsDamaging && !Costly.Contains(m.Id))
            .GroupBy(m => m.Id).Select(group => group.First())
            .OrderByDescending(m => Score(m, types))
            .ThenBy(m => m.Id)
            .Take(MaxMoves)
            .Select(m => m.Id)];
    }

    private static double Score(MoveCandidate move, IReadOnlyList<int> types) =>
        move.Stats.Power * ((move.Stats.Accuracy ?? 100) / 100.0) * (types.Contains(move.Type) ? StabMultiplier : 1);
}
