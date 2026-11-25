namespace PokeManager.Core.Pokedex;

/// <summary>The region where a species debuted, a pure function of its national number. Names are the texts <c>region.{id}</c>.</summary>
public static class RegionOfOrigin
{
    /// <summary>Region ids in debut order.</summary>
    public static IReadOnlyList<string> All { get; } = ["kanto", "johto", "hoenn", "sinnoh", "unova", "kalos", "alola"];

    /// <summary>Last national number of each region of <see cref="All"/>.</summary>
    private static readonly int[] LastOfRegion = [151, 251, 386, 493, 649, 721, 809];

    /// <summary>The region id of a national number (1-809), or null outside that range.</summary>
    public static string? Of(int national)
    {
        if (national < 1 || national > LastOfRegion[^1])
            return null;
        return All[Array.FindIndex(LastOfRegion, last => national <= last)];
    }
}
