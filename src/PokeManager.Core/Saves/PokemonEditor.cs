using System.Globalization;
using PKHeX.Core;

namespace PokeManager.Core.Saves;

/// <summary>Applies <see cref="PokemonEdit"/> changes to a PKHeX entity, validating against the save's limits.</summary>
public static class PokemonEditor
{
    public const int MaxEvTotal = 510;

    public static void Apply(PKM pk, PokemonEdit edit, SaveFile sav)
    {
        ApplySpecies(pk, edit, sav);

        if (edit.Nickname is not null)
        {
            if (edit.Nickname.Trim().Length == 0)
                pk.ClearNickname();
            else if (edit.Nickname.Length > pk.MaxStringLengthNickname)
                throw new SaveSessionException($"El mote admite como máximo {pk.MaxStringLengthNickname} caracteres.");
            else
                pk.SetNickname(edit.Nickname);
        }

        if (edit.Level is { } level)
            pk.CurrentLevel = (byte)Math.Clamp(level, Experience.MinLevel, Experience.MaxLevel);

        if (edit.Nature is { } nature)
        {
            if (nature is < 0 or > 24)
                throw new SaveSessionException("Naturaleza no válida.");
            pk.SetNature((Nature)nature);
        }

        if (edit.AbilityIndex is { } abilityIndex)
        {
            if (abilityIndex < 0 || abilityIndex >= pk.PersonalInfo.AbilityCount)
                throw new SaveSessionException("Habilidad no válida para esta especie.");
            pk.RefreshAbility(abilityIndex);
        }

        if (edit.HeldItem is { } item)
        {
            if (item < 0 || item > sav.MaxItemID)
                throw new SaveSessionException("Objeto no válido para este juego.");
            pk.ApplyHeldItem(item, sav.Context);
        }

        if (edit.Gender is { } gender)
        {
            if (FixGender((byte)gender, pk.PersonalInfo) != gender)
                throw new SaveSessionException("Género no válido para esta especie.");
            SetGender(pk, (byte)gender);
        }

        if (edit.IsShiny is { } shiny && shiny != pk.IsShiny)
            pk.SetIsShiny(shiny);

        if (edit.IsEgg is { } egg)
            pk.IsEgg = egg;

        ApplyStats(pk, edit);
        ApplyMoves(pk, edit, sav);
        ApplyOrigin(pk, edit, sav);

        pk.ResetPartyStats();
        pk.Heal();
        pk.RefreshChecksum();
    }

    private static void ApplySpecies(PKM pk, PokemonEdit edit, SaveFile sav)
    {
        if (edit.Species is null && edit.Form is null)
            return;

        var species = (ushort)(edit.Species ?? pk.Species);
        var speciesChanged = species != pk.Species;
        var form = (byte)(edit.Form ?? (speciesChanged ? 0 : pk.Form));
        if (species == 0 || species > sav.MaxSpeciesID || !sav.Personal.IsPresentInGame(species, form))
            throw new SaveSessionException("Esta especie o forma no existe en este juego.");
        if (!speciesChanged && form == pk.Form)
            return;

        var abilityIndex = Math.Max(pk.PersonalInfo.GetIndexOfAbility(pk.Ability), 0);
        pk.Species = species;
        pk.Form = form;
        SetGender(pk, FixGender(pk.Gender, pk.PersonalInfo));
        pk.RefreshAbility(Math.Min(abilityIndex, Math.Max(pk.PersonalInfo.AbilityCount - 1, 0)));
        if (!pk.IsNicknamed)
            pk.ClearNickname();
    }

    private static void ApplyStats(PKM pk, PokemonEdit edit)
    {
        if (edit.Ivs is { } ivs)
        {
            RequireSix(ivs, "IVs");
            var max = pk.MaxIV;
            pk.IV_HP = Math.Clamp(ivs[0], 0, max);
            pk.IV_ATK = Math.Clamp(ivs[1], 0, max);
            pk.IV_DEF = Math.Clamp(ivs[2], 0, max);
            pk.IV_SPA = Math.Clamp(ivs[3], 0, max);
            pk.IV_SPD = Math.Clamp(ivs[4], 0, max);
            pk.IV_SPE = Math.Clamp(ivs[5], 0, max);
        }

        if (edit.Evs is { } evs)
        {
            RequireSix(evs, "EVs");
            var max = pk.MaxEV;
            var clamped = evs.Select(v => Math.Clamp(v, 0, max)).ToArray();
            if (pk.Format >= 3 && clamped.Sum() > MaxEvTotal)
                throw new SaveSessionException($"La suma de EVs no puede superar {MaxEvTotal} (ahora suma {clamped.Sum()}).");
            pk.EV_HP = clamped[0];
            pk.EV_ATK = clamped[1];
            pk.EV_DEF = clamped[2];
            pk.EV_SPA = clamped[3];
            pk.EV_SPD = clamped[4];
            pk.EV_SPE = clamped[5];
        }
    }

    private static void ApplyMoves(PKM pk, PokemonEdit edit, SaveFile sav)
    {
        if (edit.Moves is { } moves)
        {
            var list = ToMoveList(moves, sav, "movimientos");
            if (list.All(m => m == 0))
                throw new SaveSessionException("Un Pokémon necesita al menos un movimiento.");
            pk.SetMoves(list);
            pk.FixMoves();
        }

        if (edit.PpUps is { } ups)
        {
            if (ups.Count != 4)
                throw new SaveSessionException("Se esperaban 4 valores de Más PP.");
            pk.Move1_PPUps = pk.Move1 == 0 ? 0 : Math.Clamp(ups[0], 0, 3);
            pk.Move2_PPUps = pk.Move2 == 0 ? 0 : Math.Clamp(ups[1], 0, 3);
            pk.Move3_PPUps = pk.Move3 == 0 ? 0 : Math.Clamp(ups[2], 0, 3);
            pk.Move4_PPUps = pk.Move4 == 0 ? 0 : Math.Clamp(ups[3], 0, 3);
        }

        if (edit.Moves is not null || edit.PpUps is not null)
            pk.HealPP();

        if (edit.RelearnMoves is { } relearn && pk.Format >= 6)
            pk.SetRelearnMoves(ToMoveList(relearn, sav, "movimientos recordables"));
    }

    private static void ApplyOrigin(PKM pk, PokemonEdit edit, SaveFile sav)
    {
        if (edit.OtName is { } ot)
        {
            if (ot.Trim().Length == 0 || ot.Length > pk.MaxStringLengthTrainer)
                throw new SaveSessionException($"El nombre del entrenador debe tener entre 1 y {pk.MaxStringLengthTrainer} caracteres.");
            pk.OriginalTrainerName = ot;
        }
        if (edit.OtGender is { } otGender)
            pk.OriginalTrainerGender = (byte)Math.Clamp(otGender, 0, 1);
        if (edit.Tid is { } tid)
            pk.DisplayTID = (uint)Math.Clamp(tid, 0, uint.MaxValue);
        if (edit.Sid is { } sid)
            pk.DisplaySID = (uint)Math.Clamp(sid, 0, uint.MaxValue);
        if (edit.Ball is { } ball)
        {
            if (ball < 0 || ball > sav.MaxBallID)
                throw new SaveSessionException("Poké Ball no válida para este juego.");
            pk.Ball = (byte)ball;
        }
        if (edit.MetLocation is { } met)
            pk.MetLocation = (ushort)Math.Clamp(met, 0, ushort.MaxValue);
        if (edit.MetLevel is { } metLevel)
            pk.MetLevel = (byte)Math.Clamp(metLevel, 0, Experience.MaxLevel);
        if (edit.MetDate is { } metDate)
        {
            if (!DateOnly.TryParseExact(metDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
                throw new SaveSessionException("La fecha de encuentro debe tener el formato aaaa-mm-dd.");
            pk.MetDate = date;
        }
        if (edit.EggLocation is { } eggLocation)
            pk.EggLocation = (ushort)Math.Clamp(eggLocation, 0, ushort.MaxValue);
        if (edit.Friendship is { } friendship)
            pk.CurrentFriendship = (byte)Math.Clamp(friendship, 0, 255);
        if (edit.Language is { } language)
            pk.Language = language;
        if (edit.Version is { } version)
            pk.Version = (GameVersion)version;
        if (edit.Fateful is { } fateful)
            pk.FatefulEncounter = fateful;
    }

    /// <summary>A minimal Pokémon owned by the save's trainer, used when no in-game encounter could be generated.</summary>
    public static PKM CreateBlank(SaveFile sav, ushort species, byte form)
    {
        var pk = sav.BlankPKM;
        pk.Species = species;
        pk.Form = form;
        pk.Language = sav.Language;
        pk.OriginalTrainerName = sav.OT;
        pk.OriginalTrainerGender = sav.Gender;
        pk.ID32 = sav.ID32;
        pk.Version = sav.Version;
        pk.Ball = 4; // Poké Ball
        pk.MetDate = DateOnly.FromDateTime(DateTime.Today);
        pk.CurrentLevel = 5;
        pk.MetLevel = 5;
        pk.SetRandomEC();
        pk.PID = (uint)Random.Shared.NextInt64(uint.MaxValue);
        pk.SetRandomIVs(0);
        SetGender(pk, DefaultGender(pk.PersonalInfo));
        pk.RefreshAbility(0);
        pk.CurrentFriendship = pk.PersonalInfo.BaseFriendship;
        pk.ClearNickname();

        Span<ushort> moves = stackalloc ushort[4];
        try
        {
            var analysis = new LegalityAnalysis(pk, sav.Personal, StorageSlotType.Box);
            MoveListSuggest.GetSuggestedCurrentMoves(analysis, moves, MoveSourceType.LevelUp);
        }
        catch (Exception)
        {
            moves.Clear();
        }
        if (moves.IndexOfAnyExcept((ushort)0) < 0)
            moves[0] = 33; // Tackle, so the Pokémon is usable in battle
        pk.SetMoves(moves);
        pk.FixMoves();
        pk.HealPP();

        pk.ResetPartyStats();
        pk.Heal();
        pk.RefreshChecksum();
        return pk;
    }

    public static byte DefaultGender(IGenderDetail info) => FixGender(0, info);

    /// <summary>Returns the requested gender when the species allows it, otherwise the only one it can have.</summary>
    public static byte FixGender(byte gender, IGenderDetail info)
    {
        if (info.Genderless) return 2;
        if (info.OnlyFemale) return 1;
        if (info.OnlyMale) return 0;
        return gender is 0 or 1 ? gender : (byte)0;
    }

    private static void SetGender(PKM pk, byte gender)
    {
        if (pk.Gender == gender)
            return;
        if (pk.Format >= 6)
            pk.Gender = gender;
        else
            pk.SetPIDGender(gender); // gender is derived from the PID before Gen 6
    }

    private static ushort[] ToMoveList(IReadOnlyList<int> moves, SaveFile sav, string what)
    {
        if (moves.Count != 4)
            throw new SaveSessionException($"Se esperaban 4 {what}.");
        var list = new ushort[4];
        for (var i = 0; i < 4; i++)
        {
            if (moves[i] < 0 || moves[i] > sav.MaxMoveID)
                throw new SaveSessionException($"Movimiento no válido para este juego: {moves[i]}.");
            list[i] = (ushort)moves[i];
        }
        if (list.Where(m => m != 0).GroupBy(m => m).Any(g => g.Count() > 1))
            throw new SaveSessionException($"No se puede repetir un movimiento ({what}).");
        return list;
    }

    private static void RequireSix(IReadOnlyList<int> values, string what)
    {
        if (values.Count != 6)
            throw new SaveSessionException($"Se esperaban 6 valores de {what} (PS, Atq, Def, AtEsp, DefEsp, Vel).");
    }
}
