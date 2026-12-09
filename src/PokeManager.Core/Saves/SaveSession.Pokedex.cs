using PKHeX.Core;
using PokeManager.Core.Battle;
using PokeManager.Core.Descriptions;
using PokeManager.Core.Localization;
using PokeManager.Core.Pokedex;

namespace PokeManager.Core.Saves;

public sealed partial class SaveSession
{
    private const string NationalDex = "national";

    private PokedexDto? _pokedex;
    private ObtainFinder? _obtainFinder;
    private readonly Dictionary<(int Species, int Form), PokedexDetail> _pokedexDetails = [];

    /// <summary>The regional dexes of each game (PokeAPI identifiers); the first one is the game's main dex.</summary>
    private static IReadOnlyList<string> RegionalDexes(GameVersion version) => version switch
    {
        GameVersion.B or GameVersion.W => ["original-unova"],
        GameVersion.B2 or GameVersion.W2 => ["updated-unova"],
        GameVersion.X or GameVersion.Y => ["kalos-central", "kalos-coastal", "kalos-mountain"],
        GameVersion.OR or GameVersion.AS => ["updated-hoenn"],
        GameVersion.SN or GameVersion.MN => ["original-alola", "original-melemele", "original-akala", "original-ulaula", "original-poni"],
        GameVersion.US or GameVersion.UM => ["updated-alola", "updated-melemele", "updated-akala", "updated-ulaula", "updated-poni"],
        _ => [],
    };

    /// <summary>Forgets what was worked out for the Pokédex; the language changed. The species of a game and their data never change with edits.</summary>
    private void ResetPokedex()
    {
        _pokedex = null;
        _obtainFinder = null;
        _pokedexDetails.Clear();
    }

    private ObtainFinder Finder => _obtainFinder ??= new ObtainFinder(_sav, _strings, Language);

    /// <summary>The Pokédex covers Black/White, Black 2/White 2 (generation 5) and the 3DS games (generations 6 and 7), the only ones whose encounters and dexes it knows.</summary>
    private void RequirePokedex()
    {
        if (_sav.Generation is not (5 or 6 or 7))
            throw new SaveSessionException("pokedex.unsupported", Language, []);
    }

    private bool InGame(int species) =>
        species > 0 && species <= _sav.MaxSpeciesID && RegionOfOrigin.Of(species) is not null && _sav.Personal.IsPresentInGame((ushort)species, 0);

    /// <summary>
    /// Read-only catalogue of the species of the game of the open save, ordered by the game's main regional dex
    /// (the species it does not include follow, by national number). The catalogue is cached, but the caught flags are read
    /// from the save on every call so they follow edits. Never marks the save as modified.
    /// </summary>
    public PokedexDto GetPokedex()
    {
        lock (_sync)
        {
            RequirePokedex();
            var catalogue = _pokedex ??= BuildPokedex();
            var entries = catalogue.Entries.Select(e => e with { Caught = _sav.GetCaught((ushort)e.Species) }).ToList();
            return catalogue with { Entries = entries, CaughtCount = entries.Count(e => e.Caught) };
        }
    }

    private PokedexDto BuildPokedex()
    {
        var regional = RegionalDexes(_sav.Version);
        var main = regional.Count > 0 ? regional[0] : NationalDex;
        var species = Enumerable.Range(1, _sav.MaxSpeciesID).Where(InGame).ToList();
        var mainNumbers = SpeciesCatalog.DexNumbers(main);

        var entries = species
            .Select(s => new PokedexEntry(
                s,
                mainNumbers.TryGetValue(s, out var number) ? number : null,
                Name(_strings.specieslist, s),
                SpriteSources.PokemonKey((ushort)s, 0, false, false, _sav.Context),
                TypesOf(_sav.Personal.GetFormEntry((ushort)s, 0)),
                RegionOfOrigin.Of(s)!,
                Texts.Get("region." + RegionOfOrigin.Of(s), Language),
                [.. Finder.Methods(s).Select(m => m.Kind).Distinct()]))
            .OrderBy(e => e.RegionalNumber ?? int.MaxValue)
            .ThenBy(e => e.Species)
            .ToList();

        var dexes = regional
            .Select((id, index) => new DexInfo(id, Texts.Get("pokedex." + id, Language), index == 0, species.Count(s => SpeciesCatalog.DexNumber(id, s) is not null)))
            .Append(new DexInfo(NationalDex, Texts.Get("pokedex.national", Language), regional.Count == 0, species.Count))
            .ToList();

        var regions = RegionOfOrigin.All.Select(id => new RegionOption(id, Texts.Get("region." + id, Language))).ToList();
        return new PokedexDto(main, dexes, regions, entries);
    }

    /// <summary>
    /// Read-only detail of a species (and form) of the game of the open save, or null when the species is not in it (or out of range).
    /// A form the species does not have falls back to the base form; the level is clamped to 1-100. The detail is cached per
    /// (species, form); the stat ranges are calculated for each request's level. Never marks the save as modified.
    /// </summary>
    public PokedexDetail? GetPokedexDetail(int species, int form = 0, int level = DefaultPokedexLevel)
    {
        lock (_sync)
        {
            RequirePokedex();
            if (!InGame(species))
                return null;
            level = StatCalculator.ClampLevel(level);
            var resolved = BuildSpeciesOptions((ushort)species, (byte)Math.Clamp(form, 0, byte.MaxValue)).Form;
            if (!_pokedexDetails.TryGetValue((species, resolved), out var detail))
                _pokedexDetails[(species, resolved)] = detail = BuildPokedexDetail(species, (byte)resolved);
            return detail with
            {
                Level = level,
                StatRanges = [.. StatCalculator.Ranges(detail.BaseStats, level, _sav.Generation).Select(r => new StatRangeDto(r.Min, r.Max))],
            };
        }
    }

    private const int DefaultPokedexLevel = 50;

    private PokedexDetail BuildPokedexDetail(int species, byte form)
    {
        var options = BuildSpeciesOptions((ushort)species, form);
        var region = RegionOfOrigin.Of(species)!;
        var numbers = RegionalDexes(_sav.Version)
            .Where(id => SpeciesCatalog.DexNumber(id, species) is not null)
            .Select(id => new DexNumber(id, Texts.Get("pokedex." + id, Language), SpeciesCatalog.DexNumber(id, species)!.Value))
            .ToList();

        return new PokedexDetail(
            species,
            Name(_strings.specieslist, species),
            SpriteSources.PokemonKey((ushort)species, form, false, false, _sav.Context),
            options.Types,
            SpeciesCatalog.Description(species, Language),
            region,
            Texts.Get("region." + region, Language),
            species,
            numbers,
            options.BaseStats,
            options.Forms,
            Finder.Methods(species),
            Recommend(species, form, options),
            options.HelpUrl,
            BuildFamily((ushort)species, form),
            form,
            FormName((ushort)species, form),
            DefaultPokedexLevel,
            [],
            BuildDefenses(TypeChart.ForGeneration(_sav.Generation), options.Types));
    }

    private RecommendationDto Recommend(int species, byte form, SpeciesOptions options)
    {
        var learnable = LevelUpMoves((ushort)species, form).Select(m => m.Move)
            .Concat(MachineMoves((ushort)species, form).Select(m => m.Move))
            .Distinct()
            .Select(move => new MoveCandidate(move, MoveType(move), MoveStatsOf(move)));
        var plan = Recommender.Recommend(options.BaseStats, [.. options.Types.Select(t => t.Id)], learnable);
        return new RecommendationDto(
            plan.Role,
            plan.Nature,
            Name(_strings.natures, plan.Nature),
            plan.UpStat,
            plan.DownStat,
            plan.Evs,
            [.. plan.Moves.Select(MoveOptionOf)]);
    }

    private MoveOption MoveOptionOf(int move)
    {
        var stats = MoveStatsOf(move);
        var type = MoveType(move);
        return new MoveOption(
            move, MoveName(move), type, TypeName(type), MoveInfo.GetPP(_sav.Context, (ushort)move),
            stats.Category, stats.Power, stats.Accuracy, DittobaseLinks.Move(_sav.Version, (ushort)move), DescriptionCatalog.Move(move, Language));
    }
}
