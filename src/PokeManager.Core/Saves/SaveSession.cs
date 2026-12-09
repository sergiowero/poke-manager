using PKHeX.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Emulators;
using PokeManager.Core.MelonDs;
using PokeManager.Core.Backups;
using PokeManager.Core.Localization;

namespace PokeManager.Core.Saves;

public sealed class SaveSessionException : LocalizedException
{
    public SaveSessionException(string key, params object?[] args) : base(key, Texts.DefaultLanguage, args) { }

    public SaveSessionException(string key, string language, object?[] args) : base(key, language, args) { }

    /// <summary>The same error with its message rendered in <paramref name="language"/>.</summary>
    public SaveSessionException In(string language) => new(Key, language, [.. Args]);
}

/// <summary>
/// An opened save file. All edits stay in memory until <see cref="WriteToDisk"/> is called.
/// Public members are safe to call from several threads.
/// </summary>
public sealed partial class SaveSession
{
    private readonly Lock _sync = new();
    private readonly SaveFile _sav;
    private GameStrings _strings;
    private GameStrings _secondary;
    private GameDataSource _source;
    private FilteredGameDataSource _filtered;
    private string _diskHash;
    private MetaDto? _meta;

    public string SavePath { get; }
    public GameEntry? Game { get; }
    public string Language { get; private set; }
    public bool Dirty { get; private set; }

    private SaveSession(SaveFile sav, string savePath, GameEntry? game, string language, string diskHash)
    {
        _sav = sav;
        SavePath = savePath;
        Game = game;
        Language = GameStringsProvider.Normalize(language);
        (_strings, _secondary, _source, _filtered) = LoadStrings(sav, Language);
        _diskHash = diskHash;
        RecentTrainerCache.SetRecentTrainer(sav);
        GameInfo.Strings = _strings; // PKHeX resolves location names through this global table
    }

    private static (GameStrings Strings, GameStrings Secondary, GameDataSource Source, FilteredGameDataSource Filtered) LoadStrings(SaveFile sav, string language)
    {
        var strings = GameStringsProvider.Get(language);
        var source = new GameDataSource(strings);
        return (strings, GameStringsProvider.Get(GameStringsProvider.Secondary(language)), source, new FilteredGameDataSource(sav, source, HaX: false));
    }

    /// <summary>
    /// Switches the language of every name this session returns. The save itself, its unsaved changes and the
    /// <see cref="Dirty"/> flag are untouched.
    /// </summary>
    public void SetLanguage(string language)
    {
        lock (_sync)
        {
            var normalized = GameStringsProvider.Normalize(language);
            if (normalized == Language)
                return;
            Language = normalized;
            (_strings, _secondary, _source, _filtered) = LoadStrings(_sav, Language);
            _meta = null;
            ResetPokedex();
            GameInfo.Strings = _strings;
        }
    }

    private SaveSessionException Fail(string key, params object?[] args) => new(key, Language, args);

    public static SaveSession Open(GameEntry game, string? language = null)
    {
        if (!game.Valid)
            throw new SaveSessionException(SaveDiscovery.UnsavedProblemKey, Texts.Normalize(language), []);
        return Open(game.SavePath, game, language);
    }

    public static SaveSession Open(string path, GameEntry? game = null, string? language = null)
    {
        if (!File.Exists(path))
            throw new SaveSessionException("save.notFound", Texts.Normalize(language), [path]);
        if (!SaveDiscovery.TryLoad(path, out var sav))
            throw new SaveSessionException("save.unrecognized", Texts.Normalize(language), [path]);
        return new SaveSession(sav, path, game, language ?? GameStringsProvider.DefaultLanguage, BackupService.HashFile(path));
    }

    /// <summary>Wraps an in-memory save (used by tests and blank saves); <paramref name="path"/> is where it would be written.</summary>
    public static SaveSession FromSaveFile(SaveFile sav, string path, string? language = null) =>
        new(sav, path, null, language ?? GameStringsProvider.DefaultLanguage, "");

    public SaveInfo GetInfo()
    {
        lock (_sync)
        {
            return new SaveInfo(
                _sav.Version.ToString(),
                GameStringsProvider.GetGameName(_sav.Version, Language),
                _sav.Generation,
                _sav.OT,
                _sav.PlayTimeString.Replace('ː', ':'),
                _sav.BoxCount,
                _sav.BoxSlotCount,
                _sav.HasParty ? _sav.PartyCount : 0,
                Math.Clamp(_sav.CurrentBox, 0, Math.Max(_sav.BoxCount - 1, 0)),
                _sav.Inventory.Pouches.Count > 0,
                _sav.ChecksumsValid,
                Dirty,
                Language,
                DittobaseLinks.GetGameSegment(_sav.Version),
                SavePath);
        }
    }

    // ----- Boxes and party -------------------------------------------------------------------

    public IReadOnlyList<BoxInfo> GetBoxes()
    {
        lock (_sync)
        {
            var result = new List<BoxInfo>(_sav.BoxCount);
            for (var box = 0; box < _sav.BoxCount; box++)
            {
                var count = 0;
                for (var slot = 0; slot < _sav.BoxSlotCount; slot++)
                {
                    if (_sav.GetBoxSlotAtIndex(box, slot).Species != 0)
                        count++;
                }
                result.Add(new BoxInfo(box, GetBoxName(box), count));
            }
            return result;
        }
    }

    public BoxDto GetBox(int box)
    {
        lock (_sync)
        {
            if (box < 0 || box >= _sav.BoxCount)
                throw Fail("box.missing", box + 1);
            var slots = new List<PokemonSummary>(_sav.BoxSlotCount);
            for (var slot = 0; slot < _sav.BoxSlotCount; slot++)
            {
                var loc = SlotRef.InBox(box, slot);
                slots.Add(Summarize(Read(loc), loc));
            }
            return new BoxDto(box, GetBoxName(box), slots);
        }
    }

    public IReadOnlyList<PokemonSummary> GetParty()
    {
        lock (_sync)
        {
            var result = new List<PokemonSummary>(6);
            if (!_sav.HasParty)
                return result;
            for (var slot = 0; slot < 6; slot++)
            {
                var loc = SlotRef.InParty(slot);
                result.Add(Summarize(Read(loc), loc));
            }
            return result;
        }
    }

    public PokemonDetail GetPokemon(SlotRef loc)
    {
        lock (_sync)
        {
            var pk = Read(loc);
            if (pk.Species == 0)
                throw Fail("slot.noPokemon", loc.Describe(Language));
            return Describe(pk, loc);
        }
    }

    /// <summary>Applies an edit to a slot. On an empty slot this creates a new Pokémon (Species is then required).</summary>
    public PokemonDetail Update(SlotRef loc, PokemonEdit edit)
    {
        lock (_sync)
        {
            EnsureWritable(loc);
            var pk = Read(loc);
            if (pk.Species == 0)
            {
                if (edit.Species is not { } species || species <= 0)
                    throw Fail("create.needSpecies");
                pk = CreateNew((ushort)species, (byte)(edit.Form ?? 0));
                edit = edit with { Species = null, Form = null };
            }
            else
            {
                pk = pk.Clone();
            }

            try
            {
                PokemonEditor.Apply(pk, edit, _sav);
            }
            catch (SaveSessionException e)
            {
                throw e.In(Language);
            }
            Store(loc, pk, SaveFile.SetUpdateSettings);
            Dirty = true;
            return Describe(Read(ResolveStored(loc)), ResolveStored(loc));
        }
    }

    public void Delete(SlotRef loc)
    {
        lock (_sync)
        {
            EnsureWritable(loc);
            if (Read(loc).Species == 0)
                return;
            Clear(loc);
            Dirty = true;
        }
    }

    /// <summary>Moves a Pokémon; when the destination is occupied the two are swapped.</summary>
    public void Move(SlotRef from, SlotRef to)
    {
        lock (_sync)
        {
            if (from == to)
                return;
            EnsureWritable(from);
            EnsureWritable(to);
            var moving = Read(from);
            if (moving.Species == 0)
                throw Fail("slot.noPokemon", from.Describe(Language));
            var displaced = Read(to);

            if (displaced.Species != 0)
            {
                Store(to, moving.Clone(), EntityImportSettings.None);
                Store(from, displaced.Clone(), EntityImportSettings.None);
            }
            else if (from.IsParty && to.IsParty)
            {
                // Reordering inside the party: the party has no gaps, so this just sends it to the end.
                var copy = moving.Clone();
                Clear(from);
                Store(SlotRef.InParty(_sav.PartyCount), copy, EntityImportSettings.None);
            }
            else
            {
                if (from.IsParty && _sav.PartyCount <= 1)
                    throw Fail("party.cannotEmpty");
                Store(to, moving.Clone(), EntityImportSettings.None);
                Clear(from);
            }
            Dirty = true;
        }
    }

    /// <summary>Copies a Pokémon into another slot, overwriting whatever is there.</summary>
    public void Clone(SlotRef from, SlotRef to)
    {
        lock (_sync)
        {
            if (from == to)
                return;
            EnsureWritable(to);
            var pk = Read(from);
            if (pk.Species == 0)
                throw Fail("slot.noPokemon", from.Describe(Language));
            Store(to, pk.Clone(), EntityImportSettings.None);
            Dirty = true;
        }
    }

    public (byte[] Data, string FileName) Export(SlotRef loc)
    {
        lock (_sync)
        {
            var pk = Read(loc);
            if (pk.Species == 0)
                throw Fail("slot.noPokemon", loc.Describe(Language));
            var data = new byte[pk.SIZE_STORED];
            pk.WriteDecryptedDataStored(data);
            return (data, pk.FileName);
        }
    }

    /// <summary>Imports a .pk* file into a slot, converting it to this game's format when PKHeX allows it.</summary>
    public PokemonDetail Import(SlotRef loc, byte[] data)
    {
        lock (_sync)
        {
            EnsureWritable(loc);
            var pk = EntityFormat.GetFromBytes(data, _sav.Context)
                ?? throw Fail("import.invalidFile");
            if (pk.Species == 0)
                throw Fail("import.noPokemon");

            var converted = EntityConverter.ConvertToType(pk, _sav.PKMType, out var result);
            if (converted is null)
                throw Fail("import.cannotTransfer", GameStringsProvider.GetGameName(_sav.Version, Language), result);
            if (converted.Species > _sav.MaxSpeciesID || !_sav.Personal.IsPresentInGame(converted.Species, converted.Form))
                throw Fail("species.notInGame");

            converted.ResetPartyStats();
            converted.RefreshChecksum();
            Store(loc, converted, SaveFile.SetUpdateSettings);
            Dirty = true;
            return Describe(Read(ResolveStored(loc)), ResolveStored(loc));
        }
    }

    public LegalityDto GetLegality(SlotRef loc)
    {
        lock (_sync)
        {
            var pk = Read(loc);
            if (pk.Species == 0)
                throw Fail("slot.noPokemon", loc.Describe(Language));
            return Analyze(pk, loc, verbose: true);
        }
    }

    public SpeciesOptions GetSpeciesOptions(int species, int form)
    {
        lock (_sync)
        {
            if (species <= 0 || species > _sav.MaxSpeciesID)
                throw Fail("species.invalid");
            return BuildSpeciesOptions((ushort)species, (byte)form);
        }
    }

    // ----- Writing ----------------------------------------------------------------------------

    /// <summary>The save as it would be written to disk, with checksums recalculated.</summary>
    public byte[] ToBytes()
    {
        lock (_sync)
            return _sav.Write(BinaryExportSetting.None).ToArray();
    }

    /// <summary>True when the file on disk changed since it was loaded (for example the game saved in the meantime).</summary>
    public bool HasChangedOnDisk()
    {
        lock (_sync)
            return _diskHash.Length > 0 && File.Exists(SavePath) && BackupService.HashFile(SavePath) != _diskHash;
    }

    /// <summary>
    /// Writes the save back to its file. A backup is taken first when a backup service and a game are available.
    /// Refuses when the game's emulator is running or the file changed underneath, unless <paramref name="force"/> is set.
    /// <paramref name="emulatorRunning"/> replaces the process check (null looks for the process of the game's emulator).
    /// </summary>
    public BackupManifest? WriteToDisk(BackupService? backups, bool force = false, Func<bool>? emulatorRunning = null)
    {
        lock (_sync)
        {
            if (!force)
            {
                var melonDs = Game?.Emulator == EmulatorIds.MelonDs;
                if (emulatorRunning?.Invoke() ?? (melonDs ? MelonDsInstall.IsRunning() : AzaharInstall.IsRunning()))
                    throw Fail(melonDs ? "write.melonDsOpen" : "write.azaharOpen");
                if (HasChangedOnDisk())
                    throw Fail("write.changedOnDisk");
            }

            var backup = backups is not null && Game is not null && File.Exists(SavePath)
                ? backups.Create(Game, BackupReason.BeforeWrite)
                : null;

            var data = _sav.Write(BinaryExportSetting.None).ToArray();
            Directory.CreateDirectory(Path.GetDirectoryName(SavePath)!);
            var temp = SavePath + ".pkm-tmp";
            File.WriteAllBytes(temp, data);
            File.Move(temp, SavePath, overwrite: true);

            _diskHash = BackupService.HashFile(SavePath);
            Dirty = false;
            return backup;
        }
    }

    // ----- Slot plumbing ----------------------------------------------------------------------

    private PKM Read(SlotRef loc)
    {
        Validate(loc);
        if (loc.IsParty)
            return loc.Slot < _sav.PartyCount ? _sav.GetPartySlotAtIndex(loc.Slot) : _sav.BlankPKM;
        return _sav.GetBoxSlotAtIndex(loc.Box, loc.Slot);
    }

    /// <summary>Party slots are contiguous, so a write past the end lands on the first free slot.</summary>
    private SlotRef ResolveStored(SlotRef loc) =>
        loc.IsParty ? SlotRef.InParty(Math.Min(loc.Slot, Math.Max(_sav.PartyCount - 1, 0))) : loc;

    private void Store(SlotRef loc, PKM pk, EntityImportSettings settings)
    {
        Validate(loc);
        if (loc.IsParty)
            _sav.SetPartySlotAtIndex(pk, Math.Min(loc.Slot, _sav.PartyCount), settings);
        else
            _sav.SetBoxSlotAtIndex(pk, loc.Box, loc.Slot, settings);
    }

    private void Clear(SlotRef loc)
    {
        if (loc.IsParty)
        {
            if (loc.Slot >= _sav.PartyCount)
                return;
            if (_sav.PartyCount <= 1)
                throw Fail("party.cannotEmpty");
            _sav.DeletePartySlot(loc.Slot);
        }
        else
        {
            _sav.SetBoxSlotAtIndex(_sav.BlankPKM, loc.Box, loc.Slot, EntityImportSettings.None);
        }
    }

    private void Validate(SlotRef loc)
    {
        if (loc.IsParty)
        {
            if (!_sav.HasParty || loc.Slot is < 0 or >= 6)
                throw Fail("slot.invalidParty");
            return;
        }
        if (loc.Kind != SlotRef.BoxKind)
            throw Fail("slot.unknownKind", loc.Kind);
        if (loc.Box < 0 || loc.Box >= _sav.BoxCount || loc.Slot < 0 || loc.Slot >= _sav.BoxSlotCount)
            throw Fail("slot.invalidBox");
    }

    private void EnsureWritable(SlotRef loc)
    {
        Validate(loc);
        if (!loc.IsParty && _sav.IsBoxSlotOverwriteProtected(loc.Box, loc.Slot))
            throw Fail("slot.locked", loc.Describe(Language));
    }

    private string GetBoxName(int box)
    {
        var name = _sav is IBoxDetailNameRead names ? names.GetBoxName(box) : "";
        return string.IsNullOrWhiteSpace(name) ? Texts.Get("box.defaultName", Language, box + 1) : name;
    }

    /// <summary>
    /// Builds a brand new Pokémon of a species. Tries to start from a real in-game encounter so the result
    /// is legal where possible, and falls back to a plain blank otherwise.
    /// </summary>
    private PKM CreateNew(ushort species, byte form)
    {
        if (species > _sav.MaxSpeciesID || !_sav.Personal.IsPresentInGame(species, form))
            throw Fail("species.notInGame");

        var template = _sav.BlankPKM;
        template.Species = species;
        template.Form = form;
        template.Gender = PokemonEditor.DefaultGender(template.PersonalInfo);

        try
        {
            foreach (var encounter in EncounterMovesetGenerator.GenerateEncounters(template, _sav, ReadOnlyMemory<ushort>.Empty, [_sav.Version]))
            {
                var generated = encounter.ConvertToPKM(_sav);
                var pk = EntityConverter.ConvertToType(generated, _sav.PKMType, out _);
                if (pk is null)
                    continue;
                if (pk.Species != species || pk.Form != form)
                {
                    // The encounter is a pre-evolution: evolve it in place.
                    pk.Species = species;
                    pk.Form = form;
                    pk.Gender = PokemonEditor.FixGender(pk.Gender, pk.PersonalInfo);
                    pk.RefreshAbility(Math.Clamp(pk.AbilityNumber >> 1, 0, Math.Max(pk.PersonalInfo.AbilityCount - 1, 0)));
                    pk.ClearNickname();
                }
                pk.ResetPartyStats();
                pk.RefreshChecksum();
                return pk;
            }
        }
        catch (Exception e) when (e is not SaveSessionException)
        {
            // Encounter generation is best effort; fall through to a plain blank.
        }

        return PokemonEditor.CreateBlank(_sav, species, form);
    }
}
