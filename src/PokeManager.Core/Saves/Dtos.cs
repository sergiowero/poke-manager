using PokeManager.Core.Battle;
using PokeManager.Core.Localization;

namespace PokeManager.Core.Saves;

/// <summary>Address of a Pokémon slot: a box slot ("box") or a party slot ("party", Box ignored).</summary>
public sealed record SlotRef(string Kind, int Box, int Slot)
{
    public const string BoxKind = "box";
    public const string PartyKind = "party";

    public bool IsParty => Kind == PartyKind;
    public static SlotRef InBox(int box, int slot) => new(BoxKind, box, slot);
    public static SlotRef InParty(int slot) => new(PartyKind, 0, slot);
    public string Describe(string? language) =>
        IsParty ? Texts.Get("slot.party", language, Slot + 1) : Texts.Get("slot.box", language, Box + 1, Slot + 1);

    public override string ToString() => Describe(Texts.DefaultLanguage);
}

public sealed record SaveInfo(
    string Version,
    string GameName,
    int Generation,
    string TrainerName,
    string PlayTime,
    int BoxCount,
    int BoxSlotCount,
    int PartyCount,
    int CurrentBox,
    bool HasInventory,
    bool ChecksumsValid,
    bool Dirty,
    string Language,
    string? DittobaseGame,
    string SavePath);

public sealed record BoxInfo(int Index, string Name, int Count);

public sealed record BoxDto(int Index, string Name, IReadOnlyList<PokemonSummary> Slots);

public sealed record PokemonSummary(
    SlotRef Loc,
    bool Empty,
    int Species,
    string SpeciesName,
    int Form,
    string FormName,
    string Nickname,
    bool IsNicknamed,
    int Level,
    bool IsShiny,
    bool IsEgg,
    int Gender,
    int HeldItem,
    string HeldItemName,
    string SpriteKey,
    string? ItemSpriteKey,
    bool Legal,
    bool Locked,
    IReadOnlyList<NamedOption> Types);

public sealed record MoveSlot(int Move, string Name, int Type, string TypeName, int Pp, int PpUps, int MaxPp, MoveCategory Category, int Power, int? Accuracy, string? HelpUrl, string? Description = null);

/// <summary>A move learned by leveling up. Level 1 is the starting moveset and level 0 is learned when evolving (Gen 7).</summary>
public sealed record LevelUpMove(int Level, int Move, string Name, int Type, string TypeName, int Pp, MoveCategory Category, int Power, int? Accuracy, string? HelpUrl, string? Description = null);

/// <summary>A TM or HM the Pokémon is compatible with. <see cref="Kind"/> is "TM" or "HM" and <see cref="Number"/> starts at 1 within its kind.</summary>
public sealed record MachineMove(string Kind, int Number, int Move, string Name, int Type, string TypeName, int Pp, MoveCategory Category, int Power, int? Accuracy, string? HelpUrl, string? Description = null);

/// <summary>What a species/form can learn in the game of the open save: by level (ascending) and by TM/HM (TMs first, then HMs, by number).</summary>
public sealed record LearnsetDto(IReadOnlyList<LevelUpMove> LevelUp, IReadOnlyList<MachineMove> Machines);

public sealed record LegalityDto(bool Valid, string Report, string Encounter);

public sealed record NamedOption(int Id, string Name);

public sealed record PokemonDetail(
    PokemonSummary Summary,
    long Exp,
    int Nature,
    string NatureName,
    int Ability,
    string AbilityName,
    int AbilityIndex,
    IReadOnlyList<int> Ivs,
    IReadOnlyList<int> Evs,
    IReadOnlyList<int> Stats,
    IReadOnlyList<int> BaseStats,
    IReadOnlyList<NamedOption> Types,
    IReadOnlyList<MoveSlot> Moves,
    IReadOnlyList<MoveSlot> RelearnMoves,
    string OtName,
    int OtGender,
    long Tid,
    long Sid,
    int Ball,
    string BallName,
    int MetLocation,
    string MetLocationName,
    int MetLevel,
    string? MetDate,
    int EggLocation,
    int Friendship,
    int Language,
    int Version,
    string VersionName,
    string Pid,
    string EncryptionConstant,
    bool Fateful,
    IReadOnlyList<int> MaxIvs,
    SpeciesOptions Options,
    LegalityDto Legality,
    string HelpUrl,
    string? AbilityHelpUrl,
    string? ItemHelpUrl,
    string? AbilityDescription,
    string? ItemDescription,
    LearnsetDto Learnset,
    IReadOnlyList<EvolutionStage> Family);

/// <summary>Choices that depend on the species/form: forms, abilities, genders.</summary>
public sealed record SpeciesOptions(
    int Species,
    int Form,
    IReadOnlyList<FormOption> Forms,
    IReadOnlyList<AbilityOption> Abilities,
    IReadOnlyList<int> Genders,
    IReadOnlyList<int> BaseStats,
    IReadOnlyList<NamedOption> Types,
    string HelpUrl);

public sealed record FormOption(int Form, string Name, string SpriteKey);

public sealed record AbilityOption(int Index, int Ability, string Name, bool Hidden, string? Description = null);

/// <summary>Partial update of a Pokémon. Null properties are left untouched.</summary>
public sealed record PokemonEdit
{
    public int? Species { get; init; }
    public int? Form { get; init; }
    /// <summary>Empty string resets to the species name.</summary>
    public string? Nickname { get; init; }
    public int? Level { get; init; }
    public int? Nature { get; init; }
    public int? AbilityIndex { get; init; }
    public int? HeldItem { get; init; }
    public int? Gender { get; init; }
    public bool? IsShiny { get; init; }
    public bool? IsEgg { get; init; }
    /// <summary>HP, Atk, Def, SpA, SpD, Spe.</summary>
    public IReadOnlyList<int>? Ivs { get; init; }
    /// <summary>HP, Atk, Def, SpA, SpD, Spe.</summary>
    public IReadOnlyList<int>? Evs { get; init; }
    public IReadOnlyList<int>? Moves { get; init; }
    public IReadOnlyList<int>? PpUps { get; init; }
    public IReadOnlyList<int>? RelearnMoves { get; init; }
    public string? OtName { get; init; }
    public int? OtGender { get; init; }
    public long? Tid { get; init; }
    public long? Sid { get; init; }
    public int? Ball { get; init; }
    public int? MetLocation { get; init; }
    public int? MetLevel { get; init; }
    /// <summary>ISO date (yyyy-MM-dd).</summary>
    public string? MetDate { get; init; }
    public int? EggLocation { get; init; }
    public int? Friendship { get; init; }
    public int? Language { get; init; }
    public int? Version { get; init; }
    public bool? Fateful { get; init; }
}

public sealed record TrainerDto(
    string Name,
    int Gender,
    long Tid,
    long Sid,
    int TidDigits,
    int SidDigits,
    long Money,
    long MaxMoney,
    int PlayedHours,
    int PlayedMinutes,
    int PlayedSeconds,
    int Language,
    string LanguageName,
    int MaxNameLength);

public sealed record TrainerEdit
{
    public string? Name { get; init; }
    public int? Gender { get; init; }
    public long? Tid { get; init; }
    public long? Sid { get; init; }
    public long? Money { get; init; }
    public int? PlayedHours { get; init; }
    public int? PlayedMinutes { get; init; }
    public int? PlayedSeconds { get; init; }
}

public sealed record ItemOption(int Id, string Name, string SpriteKey, int MaxCount, string? HelpUrl, string? Description = null);

public sealed record ItemSlot(int Item, string Name, string SpriteKey, int Count, int MaxCount, string? HelpUrl, string? Description = null);

public sealed record PouchDto(
    string Type,
    string Name,
    int Capacity,
    IReadOnlyList<ItemSlot> Items,
    IReadOnlyList<ItemOption> LegalItems);

public sealed record ItemCount(int Item, int Count);

public sealed record SpeciesOption(int Id, string Name, string SpriteKey, string HelpUrl, IReadOnlyList<NamedOption> Types);

public sealed record MoveOption(int Id, string Name, int Type, string TypeName, int Pp, MoveCategory Category, int Power, int? Accuracy, string? HelpUrl, string? Description = null);

public sealed record NatureOption(int Id, string Name, int Up, int Down);

public sealed record BallOption(int Id, string Name, string SpriteKey);

public sealed record MetaDto(
    IReadOnlyList<SpeciesOption> Species,
    IReadOnlyList<MoveOption> Moves,
    IReadOnlyList<ItemOption> HeldItems,
    IReadOnlyList<NamedOption> Abilities,
    IReadOnlyList<NatureOption> Natures,
    IReadOnlyList<BallOption> Balls,
    IReadOnlyList<NamedOption> Types,
    IReadOnlyList<NamedOption> Locations,
    IReadOnlyList<NamedOption> EggLocations,
    IReadOnlyList<NamedOption> Languages,
    IReadOnlyList<NamedOption> Versions,
    IReadOnlyList<string> StatNames,
    int MaxIv,
    int MaxEv,
    int MaxEvTotal,
    int MaxNicknameLength,
    int MaxTrainerNameLength);

// ----- Battle sandbox (read-only) -------------------------------------------------------------

public sealed record StatRangeDto(int Min, int Max);

/// <summary>
/// What its pre-evolution needs to evolve into a member: a <see cref="Kind"/> (the web picks the text), the level when it
/// has one and, when the kind names a game element (item, move, type, species, version), that name in the active language.
/// </summary>
public sealed record EvolutionCondition(string Kind, int? Level, string? Detail);

/// <summary>A species/form of an evolution family. <c>Conditions</c> lists every way its pre-evolution evolves into it; empty for the root.</summary>
public sealed record EvolutionMember(int Species, string SpeciesName, int Form, string FormName, string SpriteKey, int? EvolutionLevel, IReadOnlyList<EvolutionCondition> Conditions);

/// <summary>One stage of an evolution family: 0 is the root, 1 its direct evolutions, and so on. Never empty.</summary>
public sealed record EvolutionStage(int Stage, IReadOnlyList<EvolutionMember> Members);

/// <summary>How much damage an attacking type deals to the target (x4, x2, x0.5, x0.25 or x0). Neutral types are not listed.</summary>
public sealed record TypeMultiplier(int Type, string Name, double Multiplier);

/// <summary>The species/form looked up in the sandbox, with its stats at the chosen level.</summary>
public sealed record MatchupTarget(
    int Species,
    string SpeciesName,
    int Form,
    string FormName,
    string SpriteKey,
    int Level,
    IReadOnlyList<NamedOption> Types,
    IReadOnlyList<int> BaseStats,
    IReadOnlyList<StatRangeDto> StatRanges,
    IReadOnlyList<FormOption> Forms,
    IReadOnlyList<EvolutionStage> Family,
    IReadOnlyList<TypeMultiplier> Defenses);

public sealed record MatchupMove(int Move, string Name, int Type, string TypeName, MoveCategory Category, int Power, int? Accuracy, bool Stab, double Effectiveness, double Score, string? Description = null);

/// <summary>A party member in the ranking. <see cref="Stats"/> are its real stats (HP, Atk, Def, SpA, SpD, Spe); <see cref="Tier"/> is "favorable", "neutral" or "unfavorable".</summary>
public sealed record MatchupEntry(
    int Slot,
    int Species,
    string SpeciesName,
    int Form,
    string FormName,
    string Nickname,
    string SpriteKey,
    int Level,
    IReadOnlyList<int> Stats,
    IReadOnlyList<NamedOption> Types,
    MatchupMove? BestMove,
    double OffenseScore,
    double DefenseFactor,
    double Score,
    string Tier);

public sealed record MatchupDto(MatchupTarget Target, IReadOnlyList<MatchupEntry> Ranking);

// ----- Pokédex (read-only) --------------------------------------------------------------------

/// <summary>A region of origin for the filter: <see cref="Id"/> is "kanto", "johto", "hoenn", "sinnoh", "unova", "kalos" or "alola".</summary>
public sealed record RegionOption(string Id, string Name);

/// <summary>A Pokédex of the game: a regional one or the national one ("national"). <see cref="Main"/> marks the game's main regional dex.</summary>
public sealed record DexInfo(string Id, string Name, bool Main, int Count);

/// <summary>
/// One species of the game in the list. <see cref="RegionalNumber"/> is its number in the main regional dex, null when that dex does not include it.
/// <see cref="Caught"/> is the caught flag of the save's Pokédex for the species (it stays set after the Pokémon is released).
/// </summary>
public sealed record PokedexEntry(
    int Species,
    int? RegionalNumber,
    string Name,
    string SpriteKey,
    IReadOnlyList<NamedOption> Types,
    string Region,
    string RegionName,
    IReadOnlyList<string> Obtain,
    bool Caught = false);

/// <summary>The Pokédex of the open save: entries ordered by the main regional dex (those it does not include after, by national number). <see cref="CaughtCount"/> is how many entries are caught.</summary>
public sealed record PokedexDto(
    string MainDex,
    IReadOnlyList<DexInfo> Dexes,
    IReadOnlyList<RegionOption> Regions,
    IReadOnlyList<PokedexEntry> Entries,
    int CaughtCount = 0);

/// <summary>The number of a species in a regional dex of the game.</summary>
public sealed record DexNumber(string Dex, string Name, int Number);

/// <summary>The suggestion for a species: stat indexes are HP, Atk, Def, SpA, SpD, Spe; <see cref="Role"/> is "physical" or "special".</summary>
public sealed record RecommendationDto(
    string Role,
    int Nature,
    string NatureName,
    int UpStat,
    int DownStat,
    IReadOnlyList<int> Evs,
    IReadOnlyList<MoveOption> Moves);

public sealed record PokedexDetail(
    int Species,
    string Name,
    string SpriteKey,
    IReadOnlyList<NamedOption> Types,
    string? Description,
    string Region,
    string RegionName,
    int NationalNumber,
    IReadOnlyList<DexNumber> Numbers,
    IReadOnlyList<int> BaseStats,
    IReadOnlyList<FormOption> Forms,
    IReadOnlyList<Pokedex.ObtainMethod> Obtain,
    RecommendationDto Recommendation,
    string HelpUrl,
    IReadOnlyList<EvolutionStage> Family,
    int Form,
    string FormName,
    int Level,
    IReadOnlyList<StatRangeDto> StatRanges,
    IReadOnlyList<TypeMultiplier> Defenses);
