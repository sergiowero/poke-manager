using System.Globalization;
using PokeManager.Core.Localization;

namespace PokeManager.Core.Descriptions;

/// <summary>
/// Game flavor text of moves, abilities and items in Spanish and English by PKHeX id, loaded from the embedded
/// <c>descriptions.tsv</c>. A missing text falls back to the other language; no text at all is <c>null</c>.
/// </summary>
public static class DescriptionCatalog
{
    private const string ResourceName = "PokeManager.Core.Descriptions.descriptions.tsv";

    private static readonly Lazy<Tables> Data = new(Load);

    public static string? Move(int move, string? language) => Pick(Data.Value.Moves, move, language);

    public static string? Ability(int ability, string? language) => Pick(Data.Value.Abilities, ability, language);

    public static string? Item(int item, string? language) => Pick(Data.Value.Items, item, language);

    private static string? Pick(Dictionary<int, (string Es, string En)> table, int id, string? language)
    {
        if (!table.TryGetValue(id, out var text))
            return null;
        var (preferred, other) = Texts.Normalize(language) == "en" ? (text.En, text.Es) : (text.Es, text.En);
        return preferred.Length > 0 ? preferred : other.Length > 0 ? other : null;
    }

    private static Tables Load()
    {
        using var stream = typeof(DescriptionCatalog).Assembly.GetManifestResourceStream(ResourceName)
            ?? throw new InvalidOperationException($"Falta el recurso embebido {ResourceName}.");
        using var reader = new StreamReader(stream);
        var tables = new Tables([], [], []);
        while (reader.ReadLine() is { } line)
        {
            if (line.Length == 0 || line[0] == '#')
                continue;
            var parts = line.Split('\t');
            var table = parts[0] switch { "move" => tables.Moves, "ability" => tables.Abilities, _ => tables.Items };
            table[int.Parse(parts[1], CultureInfo.InvariantCulture)] = (parts[2], parts[3]);
        }
        return tables;
    }

    private sealed record Tables(
        Dictionary<int, (string Es, string En)> Moves,
        Dictionary<int, (string Es, string En)> Abilities,
        Dictionary<int, (string Es, string En)> Items);
}
