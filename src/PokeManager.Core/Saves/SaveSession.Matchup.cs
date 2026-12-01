using PKHeX.Core;
using PokeManager.Core.Battle;
using PokeManager.Core.Descriptions;

namespace PokeManager.Core.Saves;

public sealed partial class SaveSession
{
    /// <summary>
    /// Read-only battle analysis: the stats of a species/form at a level (clamped to 1-100) and the party members ranked
    /// by how well their types and moves fare against it. Never marks the save as modified.
    /// </summary>
    public MatchupDto GetMatchup(int species, int form, int level)
    {
        lock (_sync)
        {
            if (species <= 0 || species > _sav.MaxSpeciesID || !_sav.Personal.IsPresentInGame((ushort)species, 0))
                throw Fail("species.missing");

            level = StatCalculator.ClampLevel(level);
            var options = BuildSpeciesOptions((ushort)species, (byte)Math.Clamp(form, 0, byte.MaxValue));
            var chart = TypeChart.ForGeneration(_sav.Generation);
            var target = new MatchupTarget(
                species,
                Name(_strings.specieslist, species),
                options.Form,
                FormName((ushort)species, (byte)options.Form),
                SpriteSources.PokemonKey((ushort)species, (byte)options.Form, false, false, _sav.Context),
                level,
                options.Types,
                options.BaseStats,
                [.. StatCalculator.Ranges(options.BaseStats, level, _sav.Generation).Select(r => new StatRangeDto(r.Min, r.Max))],
                options.Forms,
                BuildFamily((ushort)species, (byte)options.Form),
                BuildDefenses(chart, options.Types));

            var calculator = new MatchupCalculator(chart);
            var targetTypes = options.Types.Select(t => t.Id).ToList();
            var ranking = new List<(MatchupEntry Entry, double Score)>();
            var partyCount = _sav.HasParty ? _sav.PartyCount : 0;
            for (var slot = 0; slot < partyCount; slot++)
            {
                var pk = _sav.GetPartySlotAtIndex(slot);
                if (pk.Species == 0 || pk.IsEgg)
                    continue;
                ranking.Add(BuildEntry(calculator, targetTypes, pk, slot));
            }

            return new MatchupDto(target, [.. ranking.OrderByDescending(r => r.Score).Select(r => r.Entry)]);
        }
    }

    /// <summary>
    /// The defensive profile of the target's types: every non-neutral multiplier of the generation's attacking types,
    /// weaknesses first (highest multiplier), ties by type id.
    /// </summary>
    private List<TypeMultiplier> BuildDefenses(TypeChart chart, IReadOnlyList<NamedOption> types) =>
    [
        .. chart.DefensiveProfile(types.Select(t => t.Id))
            .Where(entry => entry.Value != 1)
            .OrderByDescending(entry => entry.Value)
            .ThenBy(entry => entry.Key)
            .Select(entry => new TypeMultiplier(entry.Key, TypeName(entry.Key), entry.Value)),
    ];

    /// <summary>
    /// The evolution family of a species/form: climbs to its root and walks every branch downwards, grouped by depth.
    /// Only members present in this game are listed; depths left empty by that filter are collapsed.
    /// </summary>
    private List<EvolutionStage> BuildFamily(ushort species, byte form)
    {
        var tree = EvolutionTree.GetEvolutionTree(_sav.Context);
        var (rootSpecies, rootForm) = tree.GetBaseSpeciesForm(species, form);

        var depths = new List<List<(ushort Species, byte Form)>>();
        var seen = new HashSet<(ushort, byte)> { (rootSpecies, rootForm) };
        var levels = new Dictionary<(ushort, byte), int>();
        var conditions = new Dictionary<(ushort, byte), List<EvolutionCondition>>();
        var current = new List<(ushort Species, byte Form)> { (rootSpecies, rootForm) };
        while (current.Count > 0)
        {
            depths.Add(current);
            var next = new List<(ushort Species, byte Form)>();
            foreach (var (sp, fm) in current)
                foreach (var method in tree.Forward.GetForward(sp, fm).Span)
                {
                    var evolution = (method.Species, method.GetDestinationForm(fm));
                    if (seen.Add(evolution))
                        next.Add(evolution);
                    if (method.Method.IsLevelUpRequired && method.Level > 0)
                        levels.TryAdd(evolution, method.Level);
                    var condition = ConditionOf(sp, method);
                    if (!conditions.TryGetValue(evolution, out var list))
                        conditions[evolution] = list = [];
                    if (!list.Contains(condition))
                        list.Add(condition);
                }
            current = next;
        }

        var stages = new List<EvolutionStage>();
        foreach (var depth in depths)
        {
            var members = depth
                .Where(m => m.Species <= _sav.MaxSpeciesID && _sav.Personal.IsPresentInGame(m.Species, m.Form))
                .Select(m => new EvolutionMember(
                    m.Species,
                    Name(_strings.specieslist, m.Species),
                    m.Form,
                    FormName(m.Species, m.Form),
                    SpriteSources.PokemonKey(m.Species, m.Form, false, false, _sav.Context),
                    levels.TryGetValue(m, out var level) ? level : null,
                    conditions.TryGetValue(m, out var how) ? how : []))
                .ToList();
            if (members.Count > 0)
                stages.Add(new EvolutionStage(stages.Count, members));
        }

        return stages;
    }

    /// <summary>How an evolution method is described: a stable kind plus its level and the game element it names, in the active language.</summary>
    private EvolutionCondition ConditionOf(ushort source, EvolutionMethod method)
    {
        var level = method.Level > 0 ? (int?)method.Level : null;
        var argument = method.Argument;
        string? Item() => Name(_strings.itemlist, argument);
        string? Move() => Name(_strings.movelist, argument);
        string? Type() => TypeName(argument);
        string? Species() => Name(_strings.specieslist, argument);
        string? Version() => Name(_strings.gamelist, argument);
        return method.Method switch
        {
            EvolutionType.LevelUp => level is null ? new("levelUp", null, null) : new("level", level, null),
            EvolutionType.LevelUpECl5 or EvolutionType.LevelUpECgeq5 or EvolutionType.LevelUpNinjask => new("level", level, null),
            EvolutionType.LevelUpShedinja => new("shedinja", level, null),
            EvolutionType.LevelUpFriendship => new("friendship", null, null),
            EvolutionType.LevelUpFriendshipMorning => new("friendshipDay", null, null),
            EvolutionType.LevelUpFriendshipNight => new("friendshipNight", null, null),
            EvolutionType.LevelUpBeauty => new("beauty", null, null),
            EvolutionType.Trade => new("trade", null, null),
            EvolutionType.TradeHeldItem => new("tradeHeldItem", null, Item()),
            EvolutionType.TradeShelmetKarrablast => ShelmetKarrablastPartner(source) is { } partner
                ? new("tradeSpecies", null, Name(_strings.specieslist, partner))
                : new("special", level, null),
            EvolutionType.UseItem => new("useItem", null, Item()),
            EvolutionType.UseItemMale => new("useItemMale", null, Item()),
            EvolutionType.UseItemFemale => new("useItemFemale", null, Item()),
            EvolutionType.LevelUpATK => new("attackHigher", level, null),
            EvolutionType.LevelUpDEF => new("defenseHigher", level, null),
            EvolutionType.LevelUpAeqD => new("attackEqualsDefense", level, null),
            EvolutionType.LevelUpHeldItemDay => new("heldItemDay", null, Item()),
            EvolutionType.LevelUpHeldItemNight => new("heldItemNight", null, Item()),
            EvolutionType.LevelUpKnowMove => new("knowMove", null, Move()),
            EvolutionType.LevelUpWithTeammate => new("teammate", null, Species()),
            EvolutionType.LevelUpMale => new("levelMale", level, null),
            EvolutionType.LevelUpFemale => new("levelFemale", level, null),
            EvolutionType.LevelUpElectric => new("magneticField", null, null),
            EvolutionType.LevelUpForest => new("mossRock", null, null),
            EvolutionType.LevelUpCold => new("iceRock", null, null),
            EvolutionType.LevelUpSummit => new("mountLanakila", null, null),
            EvolutionType.LevelUpInverted => new("inverted", level, null),
            EvolutionType.LevelUpAffection50MoveType => new("affectionMoveType", null, Type()),
            // The data carries the level but no argument (Pancham needs a Dark-type party member), so it reads as a generic condition with its level.
            EvolutionType.LevelUpMoveType => new("special", level, null),
            EvolutionType.LevelUpMorning => new("levelDay", level, null),
            EvolutionType.LevelUpNight => new("levelNight", level, null),
            EvolutionType.LevelUpDusk => new("levelDusk", level, null),
            EvolutionType.LevelUpVersion => new("version", level, Version()),
            EvolutionType.LevelUpVersionDay => new("versionDay", level, Version()),
            EvolutionType.LevelUpVersionNight => new("versionNight", level, Version()),
            _ => new("special", level, null),
        };
    }

    /// <summary>Shelmet and Karrablast evolve by trading with each other; the method itself does not name the partner.</summary>
    private static int? ShelmetKarrablastPartner(ushort source) => source switch
    {
        (ushort)Species.Shelmet => (int)Species.Karrablast,
        (ushort)Species.Karrablast => (int)Species.Shelmet,
        _ => null,
    };

    private (MatchupEntry, double) BuildEntry(MatchupCalculator calculator, List<int> targetTypes, PKM pk, int slot)
    {
        var info = pk.PersonalInfo;
        var types = new List<NamedOption> { new(info.Type1, TypeName(info.Type1)) };
        if (info.Type2 != info.Type1)
            types.Add(new NamedOption(info.Type2, TypeName(info.Type2)));

        ushort[] moves = [pk.Move1, pk.Move2, pk.Move3, pk.Move4];
        var known = moves.Where(m => m != 0).Select(m => new KnownMove(m, MoveType(m), MoveData.Get(m)));
        var result = calculator.Evaluate(targetTypes, types.Select(t => t.Id).ToList(), known);

        MatchupMove? best = result.Best is { } b
            ? new MatchupMove(b.Move.Id, MoveName(b.Move.Id), b.Move.Type, TypeName(b.Move.Type),
                b.Move.Stats.Category, b.Move.Stats.Power, b.Move.Stats.Accuracy, b.Stab, b.Effectiveness, b.Score,
                DescriptionCatalog.Move(b.Move.Id, Language))
            : null;

        var stats = pk.GetStats(info);
        var entry = new MatchupEntry(
            slot, pk.Species, Name(_strings.specieslist, pk.Species), pk.Form, FormName(pk.Species, pk.Form), pk.Nickname,
            SpriteSources.PokemonKey(pk.Species, pk.Form, pk.IsShiny, false, _sav.Context),
            pk.CurrentLevel, [stats[0], stats[1], stats[2], stats[4], stats[5], stats[3]], types, best, result.OffenseScore, result.DefenseFactor, result.Score, result.Tier);
        return (entry, result.Score);
    }
}
