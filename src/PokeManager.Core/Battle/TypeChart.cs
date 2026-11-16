namespace PokeManager.Core.Battle;

/// <summary>
/// Type effectiveness table indexed by PKHeX type id (0 Normal … 17 Fairy). Gen 6+ games use the modern chart;
/// Gen 2-5 (including Virtual Console) have no Fairy type and Steel resists Ghost and Dark.
/// </summary>
public sealed class TypeChart
{
    public const int Normal = 0, Fighting = 1, Flying = 2, Poison = 3, Ground = 4, Rock = 5, Bug = 6, Ghost = 7, Steel = 8,
        Fire = 9, Water = 10, Grass = 11, Electric = 12, Psychic = 13, Ice = 14, Dragon = 15, Dark = 16, Fairy = 17;

    private const int TypeCount = 18;

    // attacker: (super effective, not very effective, no effect)
    private static readonly (int Attacker, int[] Super, int[] Resisted, int[] Immune)[] Modern =
    [
        (Normal, [], [Rock, Steel], [Ghost]),
        (Fighting, [Normal, Rock, Steel, Ice, Dark], [Flying, Poison, Bug, Psychic, Fairy], [Ghost]),
        (Flying, [Fighting, Bug, Grass], [Rock, Steel, Electric], []),
        (Poison, [Grass, Fairy], [Poison, Ground, Rock, Ghost], [Steel]),
        (Ground, [Poison, Rock, Steel, Fire, Electric], [Bug, Grass], [Flying]),
        (Rock, [Flying, Bug, Fire, Ice], [Fighting, Ground, Steel], []),
        (Bug, [Grass, Psychic, Dark], [Fighting, Flying, Poison, Ghost, Steel, Fire, Fairy], []),
        (Ghost, [Ghost, Psychic], [Dark], [Normal]),
        (Steel, [Rock, Ice, Fairy], [Steel, Fire, Water, Electric], []),
        (Fire, [Bug, Steel, Grass, Ice], [Rock, Fire, Water, Dragon], []),
        (Water, [Ground, Rock, Fire], [Water, Grass, Dragon], []),
        (Grass, [Ground, Rock, Water], [Flying, Poison, Bug, Steel, Fire, Grass, Dragon], []),
        (Electric, [Flying, Water], [Grass, Electric, Dragon], [Ground]),
        (Psychic, [Fighting, Poison], [Steel, Psychic], [Dark]),
        (Ice, [Flying, Ground, Grass, Dragon], [Steel, Fire, Water, Ice], []),
        (Dragon, [Dragon], [Steel], [Fairy]),
        (Dark, [Ghost, Psychic], [Fighting, Dark, Fairy], []),
        (Fairy, [Fighting, Dragon, Dark], [Poison, Steel, Fire], []),
    ];

    public static TypeChart Modern6 { get; } = Build(classic: false);
    public static TypeChart Classic { get; } = Build(classic: true);

    /// <summary>The chart of a game generation: Gen 6+ modern, earlier generations classic.</summary>
    public static TypeChart ForGeneration(int generation) => generation >= 6 ? Modern6 : Classic;

    private readonly double[,] _table;
    private readonly bool _classic;

    private TypeChart(double[,] table, bool classic)
    {
        _table = table;
        _classic = classic;
    }

    /// <summary>Attacking types that exist in this chart's generation (no Fairy in the classic chart).</summary>
    public IReadOnlyList<int> AttackingTypes => [.. Enumerable.Range(0, TypeCount).Where(t => !_classic || t != Fairy)];

    /// <summary>
    /// Multiplier of every attacking type of the generation against the given defending types, keyed by attacking type id
    /// and including neutral (x1) entries.
    /// </summary>
    public IReadOnlyDictionary<int, double> DefensiveProfile(IEnumerable<int> defenses)
    {
        var types = defenses.Distinct().ToList();
        return AttackingTypes.ToDictionary(attack => attack, attack => Effectiveness(attack, types));
    }

    /// <summary>Multiplier of one attacking type against one defending type.</summary>
    public double Effectiveness(int attack, int defense) =>
        attack is >= 0 and < TypeCount && defense is >= 0 and < TypeCount ? _table[attack, defense] : 1;

    /// <summary>Multiplier against one or two defending types: the product of the single multipliers.</summary>
    public double Effectiveness(int attack, IEnumerable<int> defenses)
    {
        var result = 1.0;
        foreach (var defense in defenses.Distinct())
            result *= Effectiveness(attack, defense);
        return result;
    }

    private static TypeChart Build(bool classic)
    {
        var table = new double[TypeCount, TypeCount];
        for (var a = 0; a < TypeCount; a++)
            for (var d = 0; d < TypeCount; d++)
                table[a, d] = 1;

        foreach (var (attacker, super, resisted, immune) in Modern)
        {
            if (classic && attacker == Fairy)
                continue;
            foreach (var d in super.Where(d => !classic || d != Fairy))
                table[attacker, d] = 2;
            foreach (var d in resisted.Where(d => !classic || d != Fairy))
                table[attacker, d] = 0.5;
            foreach (var d in immune.Where(d => !classic || d != Fairy))
                table[attacker, d] = 0;
        }

        if (classic)
        {
            table[Ghost, Steel] = 0.5;
            table[Dark, Steel] = 0.5;
        }
        return new TypeChart(table, classic);
    }
}
