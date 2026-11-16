namespace PokeManager.Core.Battle;

/// <summary>Min and max value a stat can reach at a level.</summary>
public sealed record StatRange(int Min, int Max);

public static class StatCalculator
{
    public const int MinLevel = 1;
    public const int MaxLevel = 100;

    public static int ClampLevel(int level) => Math.Clamp(level, MinLevel, MaxLevel);

    /// <summary>
    /// Range of each stat (HP, Atk, Def, SpA, SpD, Spe) for the base stats at a level. The minimum assumes IV 0, EV 0 and a
    /// hindering nature; the maximum IV 31, EV 252 and a boosting nature. Gen 1-2 games use DV 0/15, no stat exp/max stat exp and no nature.
    /// </summary>
    public static IReadOnlyList<StatRange> Ranges(IReadOnlyList<int> baseStats, int level, int generation)
    {
        level = ClampLevel(level);
        var result = new StatRange[6];
        for (var i = 0; i < 6; i++)
        {
            var b = baseStats[i];
            result[i] = generation <= 2
                ? new StatRange(Classic(b, 0, 0, level, i == 0), Classic(b, 15, 63, level, i == 0))
                : new StatRange(Modern(b, 0, 0, level, i == 0, 9), Modern(b, 31, 252, level, i == 0, 11));
        }
        return result;
    }

    private static int Modern(int b, int iv, int ev, int level, bool hp, int natureTenths)
    {
        var core = (2 * b + iv + ev / 4) * level / 100;
        return hp ? core + level + 10 : (core + 5) * natureTenths / 10;
    }

    private static int Classic(int b, int dv, int statExpBonus, int level, bool hp)
    {
        var core = ((b + dv) * 2 + statExpBonus) * level / 100;
        return hp ? core + level + 10 : core + 5;
    }
}
