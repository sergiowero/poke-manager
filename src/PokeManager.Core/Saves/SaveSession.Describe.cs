using PKHeX.Core;
using PokeManager.Core.Battle;
using PokeManager.Core.Descriptions;
using PokeManager.Core.Localization;

namespace PokeManager.Core.Saves;

public sealed partial class SaveSession
{
    private static readonly string[] StatNamesEs = ["PS", "Ataque", "Defensa", "At. Esp.", "Def. Esp.", "Velocidad"];
    private static readonly string[] StatNamesEn = ["HP", "Attack", "Defense", "Sp. Atk", "Sp. Def", "Speed"];

    /// <summary>Nature stat order used by the games (Atk, Def, Spe, SpA, SpD) mapped to this API's order.</summary>
    private static readonly int[] NatureStatToApi = [1, 2, 5, 3, 4];

    public MetaDto GetMeta()
    {
        lock (_sync)
            return _meta ??= BuildMeta();
    }

    private MetaDto BuildMeta()
    {
        var version = _sav.Version;
        var context = _sav.Context;

        var species = _filtered.Species
            .Where(s => s.Value > 0)
            .Select(s => new SpeciesOption(
                s.Value, s.Text,
                SpriteSources.PokemonKey((ushort)s.Value, 0, false, false, context),
                DittobaseLinks.Pokemon(version, (ushort)s.Value, 0, context),
                TypesOf(_sav.Personal.GetFormEntry((ushort)s.Value, 0))))
            .ToList();

        var moves = _filtered.Moves
            .Select(m =>
            {
                var stats = MoveStatsOf(m.Value);
                return new MoveOption(
                    m.Value, m.Value == 0 ? "—" : MoveName(m.Value),
                    MoveType(m.Value), TypeName(MoveType(m.Value)),
                    m.Value == 0 ? 0 : MoveInfo.GetPP(context, (ushort)m.Value),
                    stats.Category, stats.Power, stats.Accuracy,
                    m.Value == 0 ? null : DittobaseLinks.Move(version, (ushort)m.Value),
                    DescriptionCatalog.Move(m.Value, Language));
            })
            .ToList();

        var items = _filtered.Items
            .Select(i => new ItemOption(
                i.Value, i.Value == 0 ? "—" : ItemName(i.Value),
                SpriteSources.ItemKey(i.Value), 1,
                i.Value == 0 ? null : DittobaseLinks.Item(version, i.Value),
                DescriptionCatalog.Item(i.Value, Language)))
            .ToList();

        var natures = _filtered.Natures
            .Select(n =>
            {
                var up = n.Value / 5;
                var down = n.Value % 5;
                return up == down || n.Value is < 0 or > 24
                    ? new NatureOption(n.Value, n.Text, -1, -1)
                    : new NatureOption(n.Value, n.Text, NatureStatToApi[up], NatureStatToApi[down]);
            })
            .ToList();

        var englishBalls = GameStringsProvider.English.balllist;
        var balls = _filtered.Balls
            .Select(b => new BallOption(
                b.Value, b.Text,
                b.Value > 0 && b.Value < englishBalls.Length ? Slugs.Hyphenated(englishBalls[b.Value]) : "unknown"))
            .ToList();

        return new MetaDto(
            species,
            moves,
            items,
            ToOptions(_filtered.Abilities),
            natures,
            balls,
            [.. _strings.types.Select((name, index) => new NamedOption(index, name))],
            ToOptions(_source.Met.GetLocationList(version, context, egg: false)),
            ToOptions(_source.Met.GetLocationList(version, context, egg: true)),
            ToOptions(_filtered.Languages),
            ToOptions(_filtered.Games),
            Language == "es" ? StatNamesEs : StatNamesEn,
            _sav.MaxIV,
            _sav.MaxEV,
            _sav.Generation >= 3 ? PokemonEditor.MaxEvTotal : _sav.MaxEV * 6,
            _sav.MaxStringLengthNickname,
            _sav.MaxStringLengthTrainer);
    }

    private static List<NamedOption> ToOptions(IEnumerable<ComboItem> items) =>
        [.. items.Select(i => new NamedOption(i.Value, i.Text))];

    private PokemonSummary Summarize(PKM pk, SlotRef loc)
    {
        var locked = !loc.IsParty && _sav.IsBoxSlotOverwriteProtected(loc.Box, loc.Slot);
        if (pk.Species == 0)
            return new PokemonSummary(loc, true, 0, "", 0, "", "", false, 0, false, false, 2, 0, "", "unknown", null, true, locked, []);

        return new PokemonSummary(
            loc,
            false,
            pk.Species,
            Name(_strings.specieslist, pk.Species),
            pk.Form,
            FormName(pk.Species, pk.Form),
            pk.Nickname,
            pk.IsNicknamed,
            pk.CurrentLevel,
            pk.IsShiny,
            pk.IsEgg,
            pk.Gender,
            pk.HeldItem,
            pk.HeldItem > 0 ? ItemName(pk.HeldItem) : "",
            SpriteSources.PokemonKey(pk.Species, pk.Form, pk.IsShiny, pk.IsEgg, _sav.Context),
            pk.HeldItem > 0 ? SpriteSources.ItemKey(pk.HeldItem) : null,
            IsLegal(pk, loc),
            locked,
            TypesOf(_sav.Personal.GetFormEntry(pk.Species, pk.Form)));
    }

    private PokemonDetail Describe(PKM pk, SlotRef loc)
    {
        var version = _sav.Version;
        var stats = pk.GetStats(pk.PersonalInfo);
        var abilityIndex = pk.PersonalInfo.GetIndexOfAbility(pk.Ability);
        if (abilityIndex < 0)
            abilityIndex = Math.Clamp(pk.AbilityNumber >> 1, 0, Math.Max(pk.PersonalInfo.AbilityCount - 1, 0));

        Span<ushort> relearn = stackalloc ushort[4];
        pk.GetRelearnMoves(relearn);

        var options = BuildSpeciesOptions(pk.Species, pk.Form);
        return new PokemonDetail(
            Summarize(pk, loc),
            pk.EXP,
            (int)pk.Nature,
            Name(_strings.natures, (int)pk.Nature),
            pk.Ability,
            Name(_strings.abilitylist, pk.Ability),
            abilityIndex,
            [pk.IV_HP, pk.IV_ATK, pk.IV_DEF, pk.IV_SPA, pk.IV_SPD, pk.IV_SPE],
            [pk.EV_HP, pk.EV_ATK, pk.EV_DEF, pk.EV_SPA, pk.EV_SPD, pk.EV_SPE],
            [stats[0], stats[1], stats[2], stats[4], stats[5], stats[3]],
            options.BaseStats,
            options.Types,
            [
                DescribeMove(pk.Move1, pk.Move1_PP, pk.Move1_PPUps, pk),
                DescribeMove(pk.Move2, pk.Move2_PP, pk.Move2_PPUps, pk),
                DescribeMove(pk.Move3, pk.Move3_PP, pk.Move3_PPUps, pk),
                DescribeMove(pk.Move4, pk.Move4_PP, pk.Move4_PPUps, pk),
            ],
            [.. relearn.ToArray().Select(m => DescribeMove(m, 0, 0, pk))],
            pk.OriginalTrainerName,
            pk.OriginalTrainerGender,
            pk.DisplayTID,
            pk.DisplaySID,
            pk.Ball,
            Name(_strings.balllist, pk.Ball),
            pk.MetLocation,
            SafeLocationName(pk, egg: false),
            pk.MetLevel,
            pk.MetDate?.ToString("yyyy-MM-dd"),
            pk.EggLocation,
            pk.CurrentFriendship,
            pk.Language,
            (int)pk.Version,
            GameStringsProvider.GetGameName(pk.Version, Language),
            pk.PID.ToString("X8"),
            pk.EncryptionConstant.ToString("X8"),
            pk.FatefulEncounter,
            [pk.MaxIV, pk.MaxEV],
            options,
            Analyze(pk, loc, verbose: false),
            options.HelpUrl,
            pk.Ability > 0 ? DittobaseLinks.Ability(version, pk.Ability) : null,
            pk.HeldItem > 0 ? DittobaseLinks.Item(version, pk.HeldItem) : null,
            DescriptionCatalog.Ability(pk.Ability, Language),
            DescriptionCatalog.Item(pk.HeldItem, Language),
            DescribeLearnset(pk, (byte)options.Form),
            BuildFamily(pk.Species, (byte)options.Form));
    }

    private MoveSlot DescribeMove(ushort move, int pp, int ppUps, PKM pk)
    {
        if (move == 0)
            return new MoveSlot(0, "—", 0, "", 0, 0, 0, MoveCategory.Status, 0, null, null);
        var type = MoveType(move);
        var stats = MoveStatsOf(move);
        return new MoveSlot(
            move, MoveName(move), type, TypeName(type),
            pp, ppUps, pk.GetMovePP(move, ppUps),
            stats.Category, stats.Power, stats.Accuracy,
            DittobaseLinks.Move(_sav.Version, move),
            DescriptionCatalog.Move(move, Language));
    }

    /// <summary>Category, power and accuracy of a move from moves.csv; the empty slot (id 0) and unknown ids are status moves without power or accuracy.</summary>
    private static MoveStats MoveStatsOf(int move) => MoveData.Get(move);

    /// <summary>One or two distinct types of a personal entry.</summary>
    private List<NamedOption> TypesOf(IPersonalType info)
    {
        var types = new List<NamedOption> { new(info.Type1, TypeName(info.Type1)) };
        if (info.Type2 != info.Type1)
            types.Add(new NamedOption(info.Type2, TypeName(info.Type2)));
        return types;
    }

    private SpeciesOptions BuildSpeciesOptions(ushort species, byte form)
    {
        var table = _sav.Personal;
        var context = _sav.Context;
        var formCount = Math.Max((int)table.GetFormEntry(species, 0).FormCount, 1);
        if (form >= formCount || !table.IsPresentInGame(species, form))
            form = 0;
        var info = table.GetFormEntry(species, form);

        var formNames = FormConverter.GetFormList(species, _strings.types, _strings.forms, GameInfo.GenderSymbolASCII, context);
        var forms = new List<FormOption>();
        for (var i = 0; i < formCount; i++)
        {
            if (!table.IsPresentInGame(species, (byte)i))
                continue;
            var name = i < formNames.Length && !string.IsNullOrWhiteSpace(formNames[i]) ? formNames[i] : (i == 0 ? Texts.Get("form.normal", Language) : Texts.Get("form.number", Language, i));
            forms.Add(new FormOption(i, name, SpriteSources.PokemonKey(species, (byte)i, false, false, context)));
        }

        var abilities = new List<AbilityOption>();
        for (var i = 0; i < info.AbilityCount; i++)
        {
            var ability = info.GetAbilityAtIndex(i);
            abilities.Add(new AbilityOption(i, ability, Name(_strings.abilitylist, ability), Hidden: i == 2, DescriptionCatalog.Ability(ability, Language)));
        }

        int[] genders = info.Genderless ? [2] : info.OnlyFemale ? [1] : info.OnlyMale ? [0] : [0, 1];

        return new SpeciesOptions(
            species, form, forms, abilities, genders,
            [info.HP, info.ATK, info.DEF, info.SPA, info.SPD, info.SPE],
            TypesOf(info),
            DittobaseLinks.Pokemon(_sav.Version, species, form, context));
    }

    private bool IsLegal(PKM pk, SlotRef loc)
    {
        try
        {
            return new LegalityAnalysis(pk, _sav.Personal, SlotType(loc)).Valid;
        }
        catch (Exception)
        {
            return false;
        }
    }

    private LegalityDto Analyze(PKM pk, SlotRef loc, bool verbose)
    {
        try
        {
            var analysis = new LegalityAnalysis(pk, _sav.Personal, SlotType(loc));
            var report = LegalityFormatting.Report(analysis, Language, verbose);
            var encounter = analysis.EncounterMatch.LongName;
            return new LegalityDto(analysis.Valid, report, encounter);
        }
        catch (Exception e)
        {
            return new LegalityDto(false, Texts.Get("legality.failed", Language, e.Message), "");
        }
    }

    private static StorageSlotType SlotType(SlotRef loc) => loc.IsParty ? StorageSlotType.Party : StorageSlotType.Box;

    private string FormName(ushort species, byte form)
    {
        if (form == 0)
            return "";
        try
        {
            return FormConverter.GetStringFromForm(species, form, _strings, GameInfo.GenderSymbolASCII, _sav.Context);
        }
        catch (Exception)
        {
            return "";
        }
    }

    private string SafeLocationName(PKM pk, bool egg)
    {
        try
        {
            return pk.GetLocationString(egg);
        }
        catch (Exception)
        {
            return "";
        }
    }

    private int MoveType(int move)
    {
        var table = MoveInfo.GetTypeTable(_sav.Context);
        return move >= 0 && move < table.Length ? table[move] : 0;
    }

    private string TypeName(int type) => Name(_strings.types, type);

    private static string Name(string[] list, int index) =>
        index >= 0 && index < list.Length ? list[index] : "";

    /// <summary>«{move in the active language} ({move in the other language})».</summary>
    private string MoveName(int move) => GameStringsProvider.Bilingual(_strings.movelist, _secondary.movelist, move);

    /// <summary>«{item in the active language} ({item in the other language})».</summary>
    private string ItemName(int item) => GameStringsProvider.Bilingual(_strings.itemlist, _secondary.itemlist, item);
}
