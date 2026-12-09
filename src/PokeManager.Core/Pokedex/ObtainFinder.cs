using PKHeX.Core;
using PokeManager.Core.Saves;

namespace PokeManager.Core.Pokedex;

/// <summary>How a species is obtained in a game version. <see cref="Kind"/> is one of the <see cref="ObtainKinds"/> constants.</summary>
/// <param name="Locations">Where it is found (wild, gift/static, in-game trade); empty for the other kinds.</param>
/// <param name="FromSpecies">The species it evolves from (evolution) or whose line it is bred from (breeding).</param>
/// <param name="Version">The counterpart game (version trade), as «Pokémon Y».</param>
public sealed record ObtainMethod(
    string Kind,
    IReadOnlyList<ObtainLocation> Locations,
    int? FromSpecies = null,
    string? FromSpeciesName = null,
    string? Version = null);

/// <summary>A place of an encounter; the levels are those of the encounter (the same for a fixed gift) and null when unknown.</summary>
public sealed record ObtainLocation(int Id, string Name, int? MinLevel, int? MaxLevel);

public static class ObtainKinds
{
    public const string Wild = "wild";
    public const string Gift = "gift";
    public const string Trade = "trade";
    public const string Breeding = "breeding";
    public const string Evolution = "evolution";
    public const string VersionTrade = "versionTrade";
    public const string EventOnly = "eventOnly";
    public const string Unavailable = "unavailable";
}

/// <summary>
/// Works out how each species is obtained in the version of a save from PKHeX's encounter data. Read-only.
/// A "native" species is one the version itself provides: an own wild, gift/static or in-game trade encounter, an
/// evolution of a native species, or an egg of a line that has a native member. Mystery gifts never make a species native.
/// </summary>
internal sealed class ObtainFinder(SaveFile sav, GameStrings strings, string language)
{
    /// <summary>Static encounters at pseudo-locations from 40000 up (e.g. «a lovely place») are event distributions, not places of the game.</summary>
    private const int FirstEventLocation = 40000;

    private readonly Dictionary<(GameVersion, int), Found> _found = [];

    private sealed record Found(
        List<ObtainLocation> Wild, List<ObtainLocation> Gift, List<ObtainLocation> Trade, bool Egg, bool Event)
    {
        public bool Native => Wild.Count + Gift.Count + Trade.Count > 0;
    }

    private static readonly Found Nothing = new([], [], [], false, false);

    /// <summary>The version of the same game that has what this one lacks (B↔W, B2↔W2, X↔Y, OR↔AS, SN↔MN, US↔UM), or null.</summary>
    public static GameVersion? Counterpart(GameVersion version) => version switch
    {
        GameVersion.B => GameVersion.W,
        GameVersion.W => GameVersion.B,
        GameVersion.B2 => GameVersion.W2,
        GameVersion.W2 => GameVersion.B2,
        GameVersion.X => GameVersion.Y,
        GameVersion.Y => GameVersion.X,
        GameVersion.OR => GameVersion.AS,
        GameVersion.AS => GameVersion.OR,
        GameVersion.SN => GameVersion.MN,
        GameVersion.MN => GameVersion.SN,
        GameVersion.US => GameVersion.UM,
        GameVersion.UM => GameVersion.US,
        _ => null,
    };

    /// <summary>Every way to obtain the species in the save's version; never empty.</summary>
    public List<ObtainMethod> Methods(int species)
    {
        var version = sav.Version;
        var own = Find(version, species);
        var methods = new List<ObtainMethod>();
        if (own.Wild.Count > 0)
            methods.Add(new ObtainMethod(ObtainKinds.Wild, own.Wild));
        if (own.Gift.Count > 0)
            methods.Add(new ObtainMethod(ObtainKinds.Gift, own.Gift));
        if (own.Trade.Count > 0)
            methods.Add(new ObtainMethod(ObtainKinds.Trade, own.Trade));

        // Evolving only helps when the pre-evolution can itself be had in this version.
        if (PreEvolution(species) is { } pre && Methods(pre).All(m => m.Kind != ObtainKinds.Unavailable))
            methods.Add(new ObtainMethod(ObtainKinds.Evolution, [], pre, SpeciesName(pre)));

        if (own.Egg)
        {
            // An egg needs a parent: the species itself when the game provides it, otherwise the first member of its line that it does.
            var source = Family(species).Prepend(species).FirstOrDefault(member => Find(version, member).Native);
            if (source != 0)
                methods.Add(new ObtainMethod(ObtainKinds.Breeding, [], source, SpeciesName(source)));
        }

        if (!IsNative(version, species) && Counterpart(version) is { } other && IsNative(other, species))
            methods.Add(new ObtainMethod(ObtainKinds.VersionTrade, [], Version: GameStringsProvider.GetGameName(other, language)));

        if (methods.Count == 0)
            methods.Add(new ObtainMethod(own.Event ? ObtainKinds.EventOnly : ObtainKinds.Unavailable, []));
        return methods;
    }

    private string SpeciesName(int species) => species >= 0 && species < strings.specieslist.Length ? strings.specieslist[species] : "";

    private bool IsNative(GameVersion version, int species)
    {
        var seen = new HashSet<int>();
        while (true)
        {
            var found = Find(version, species);
            if (found.Native)
                return true;
            if (found.Egg && Family(species).Any(member => Find(version, member).Native))
                return true;
            if (!seen.Add(species) || PreEvolution(species) is not { } pre)
                return false;
            species = pre;
        }
    }

    private Found Find(GameVersion version, int species)
    {
        if (_found.TryGetValue((version, species), out var cached))
            return cached;
        return _found[(version, species)] = Search(version, species);
    }

    private Found Search(GameVersion version, int species)
    {
        if (species <= 0 || species > sav.MaxSpeciesID)
            return Nothing;
        var wild = new SortedDictionary<int, (int Min, int Max)>();
        var gift = new SortedDictionary<int, (int Min, int Max)>();
        var trade = new SortedDictionary<int, (int Min, int Max)>();
        var egg = false;
        var isEvent = false;

        var template = sav.BlankPKM;
        template.Species = (ushort)species;
        template.Form = 0;
        template.Gender = PokemonEditor.DefaultGender(template.PersonalInfo);
        try
        {
            foreach (var encounter in EncounterMovesetGenerator.GenerateEncounters(template, sav, ReadOnlyMemory<ushort>.Empty, [version]))
            {
                if (encounter.Species != species)
                    continue;
                if (encounter is MysteryGift)
                    isEvent = true;
                else if (encounter.IsEgg)
                    egg = true;
                else if (encounter is EncounterSlot5 or EncounterSlot6XY or EncounterSlot6AO or EncounterSlot7)
                    Add(wild, encounter);
                else if (encounter is EncounterStatic5 or EncounterStatic5N or EncounterStatic5Entree or EncounterStatic5Radar
                         or EncounterStatic6 or EncounterStatic7)
                {
                    // A static at a pseudo-location is an event distribution, not a place of the game, so it is no gift.
                    // The only species with one (Magearna) is event only through its mystery gifts (see the test).
                    if (LocationOf(encounter) < FirstEventLocation)
                        Add(gift, encounter);
                }
                else if (encounter is EncounterTrade5BW or EncounterTrade5B2W2 or EncounterTrade6 or EncounterTrade7)
                    Add(trade, encounter);
            }
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException)
        {
            // Encounter generation is best effort for a version it does not know.
        }
        return new Found(Locations(wild, version), Locations(gift, version), Locations(trade, version), egg, isEvent);
    }

    private static int LocationOf(IEncounterable encounter) => encounter is ILocation location ? location.Location : -1;

    private static void Add(SortedDictionary<int, (int Min, int Max)> places, IEncounterable encounter)
    {
        var location = LocationOf(encounter);
        places[location] = places.TryGetValue(location, out var range)
            ? (Math.Min(range.Min, encounter.LevelMin), Math.Max(range.Max, encounter.LevelMax))
            : (encounter.LevelMin, encounter.LevelMax);
    }

    private List<ObtainLocation> Locations(SortedDictionary<int, (int Min, int Max)> places, GameVersion version) =>
    [
        .. places.Select(place => new ObtainLocation(
            place.Key, LocationName(place.Key, version), place.Value.Min > 0 ? place.Value.Min : null, place.Value.Max > 0 ? place.Value.Max : null)),
    ];

    private string LocationName(int location, GameVersion version)
    {
        try
        {
            return location < 0 ? "" : strings.GetLocationName(false, (ushort)location, (byte)sav.Generation, (byte)sav.Generation, version);
        }
        catch (Exception e) when (e is ArgumentException or IndexOutOfRangeException)
        {
            return "";
        }
    }

    // ----- Evolution families ------------------------------------------------------------------

    /// <summary>The species this one evolves from directly, when that species is in the game.</summary>
    public int? PreEvolution(int species)
    {
        var tree = EvolutionTree.GetEvolutionTree(sav.Context);
        var (rootSpecies, rootForm) = tree.GetBaseSpeciesForm((ushort)species, 0);
        var parents = new Dictionary<(ushort, byte), (ushort, byte)>();
        var queue = new Queue<(ushort Species, byte Form)>([(rootSpecies, rootForm)]);
        var seen = new HashSet<(ushort, byte)> { (rootSpecies, rootForm) };
        while (queue.Count > 0)
        {
            var (sp, fm) = queue.Dequeue();
            foreach (var method in tree.Forward.GetForward(sp, fm).Span)
            {
                var next = (method.Species, method.GetDestinationForm(fm));
                if (!seen.Add(next))
                    continue;
                parents[next] = (sp, fm);
                queue.Enqueue(next);
            }
        }
        var candidates = parents.Where(p => p.Key.Item1 == species).Select(p => p.Value).OrderBy(p => p.Item2).ToList();
        if (candidates.Count == 0 || candidates[0].Item1 == species)
            return null;
        var pre = candidates[0].Item1;
        return pre <= sav.MaxSpeciesID && sav.Personal.IsPresentInGame(pre, 0) ? pre : null;
    }

    /// <summary>The species of the evolution family of <paramref name="species"/> that are in the game, root first.</summary>
    private List<int> Family(int species)
    {
        var tree = EvolutionTree.GetEvolutionTree(sav.Context);
        var (rootSpecies, rootForm) = tree.GetBaseSpeciesForm((ushort)species, 0);
        var members = new List<int> { rootSpecies };
        var queue = new Queue<(ushort Species, byte Form)>([(rootSpecies, rootForm)]);
        var seen = new HashSet<(ushort, byte)> { (rootSpecies, rootForm) };
        while (queue.Count > 0)
        {
            var (sp, fm) = queue.Dequeue();
            foreach (var method in tree.Forward.GetForward(sp, fm).Span)
            {
                var next = (method.Species, method.GetDestinationForm(fm));
                if (!seen.Add(next))
                    continue;
                queue.Enqueue(next);
                if (!members.Contains(next.Species))
                    members.Add(next.Species);
            }
        }
        return [.. members.Where(m => m <= sav.MaxSpeciesID && sav.Personal.IsPresentInGame((ushort)m, 0))];
    }
}
