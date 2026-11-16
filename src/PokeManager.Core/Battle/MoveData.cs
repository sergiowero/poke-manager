using System.Globalization;

namespace PokeManager.Core.Battle;

public enum MoveCategory { Status = 0, Physical = 1, Special = 2 }

/// <summary>Base power and damage category of a move.</summary>
public readonly record struct MoveStats(int Power, MoveCategory Category)
{
    /// <summary>A move that deals damage: physical or special with a base power above 0.</summary>
    public bool IsDamaging => Category != MoveCategory.Status && Power > 0;
}

/// <summary>Move power and category by PKHeX move id, loaded from the embedded <c>moves.csv</c>.</summary>
public static class MoveData
{
    private const string ResourceName = "PokeManager.Core.Battle.moves.csv";

    private static readonly Lazy<IReadOnlyDictionary<int, MoveStats>> Table = new(Load);

    /// <summary>Data of a move; unknown ids behave like a status move.</summary>
    public static MoveStats Get(int move) =>
        Table.Value.TryGetValue(move, out var stats) ? stats : new MoveStats(0, MoveCategory.Status);

    private static Dictionary<int, MoveStats> Load()
    {
        using var stream = typeof(MoveData).Assembly.GetManifestResourceStream(ResourceName)
            ?? throw new InvalidOperationException($"Falta el recurso embebido {ResourceName}.");
        using var reader = new StreamReader(stream);
        var table = new Dictionary<int, MoveStats>();
        while (reader.ReadLine() is { } line)
        {
            if (line.Length == 0 || line[0] == '#')
                continue;
            var parts = line.Split(',');
            table[int.Parse(parts[0], CultureInfo.InvariantCulture)] = new MoveStats(
                int.Parse(parts[1], CultureInfo.InvariantCulture),
                (MoveCategory)int.Parse(parts[2], CultureInfo.InvariantCulture));
        }
        return table;
    }
}
