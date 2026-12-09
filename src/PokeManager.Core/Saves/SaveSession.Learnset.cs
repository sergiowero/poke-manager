using PKHeX.Core;
using PokeManager.Core.Battle;
using PokeManager.Core.Descriptions;

namespace PokeManager.Core.Saves;

public sealed partial class SaveSession
{
    /// <summary>TMs numbered before the HMs in the machine tables: 95 in Gen 5, 100 in Gen 6 and 7.</summary>
    private int TmCount => _sav.Generation == 5 ? 95 : 100;

    private static readonly LearnsetDto EmptyLearnset = new([], []);

    /// <summary>Level-up moves and compatible TM/HM of the species and form in the game of the open save.</summary>
    internal LearnsetDto DescribeLearnset(PKM pk, byte form)
    {
        if (pk.IsEgg || pk.Species == 0 || pk.Species > _sav.MaxSpeciesID || !_sav.Personal.IsPresentInGame(pk.Species, form))
            return EmptyLearnset;
        return new LearnsetDto(LevelUpMoves(pk.Species, form), MachineMoves(pk.Species, form));
    }

    private List<LevelUpMove> LevelUpMoves(ushort species, byte form)
    {
        var learnset = _sav.Version switch
        {
            GameVersion.B or GameVersion.W => LearnSource5BW.Instance.GetLearnset(species, form),
            GameVersion.B2 or GameVersion.W2 => LearnSource5B2W2.Instance.GetLearnset(species, form),
            GameVersion.X or GameVersion.Y => LearnSource6XY.Instance.GetLearnset(species, form),
            GameVersion.AS or GameVersion.OR => LearnSource6AO.Instance.GetLearnset(species, form),
            GameVersion.SN or GameVersion.MN => LearnSource7SM.Instance.GetLearnset(species, form),
            GameVersion.US or GameVersion.UM => LearnSource7USUM.Instance.GetLearnset(species, form),
            _ => null,
        };
        if (learnset is null)
            return [];

        var moves = learnset.GetAllMoves().ToArray();
        var levels = learnset.GetAllLevels().ToArray();
        return [.. moves
            .Select((move, index) => (Move: (int)move, Level: (int)levels[index]))
            .Where(entry => entry.Move != 0)
            .OrderBy(entry => entry.Level)
            .Select(entry =>
            {
                var type = MoveType(entry.Move);
                var stats = MoveStatsOf(entry.Move);
                return new LevelUpMove(
                    entry.Level, entry.Move, MoveName(entry.Move), type, TypeName(type),
                    MoveInfo.GetPP(_sav.Context, (ushort)entry.Move), stats.Category, stats.Power, stats.Accuracy, DittobaseLinks.Move(_sav.Version, (ushort)entry.Move),
                    DescriptionCatalog.Move(entry.Move, Language));
            })];
    }

    private List<MachineMove> MachineMoves(ushort species, byte form)
    {
        var machines = _sav.Version switch
        {
            GameVersion.B or GameVersion.W or GameVersion.B2 or GameVersion.W2 => PersonalInfo5BW.MachineMoves,
            GameVersion.X or GameVersion.Y => LearnSource6XY.MachineMoves,
            GameVersion.AS or GameVersion.OR => LearnSource6AO.MachineMoves,
            GameVersion.SN or GameVersion.MN or GameVersion.US or GameVersion.UM => PersonalInfo7.MachineMoves,
            _ => default,
        };
        if (machines.IsEmpty || _sav.Personal.GetFormEntry(species, form) is not IPersonalInfoTM info)
            return [];

        var result = new List<MachineMove>();
        for (var index = 0; index < machines.Length; index++)
        {
            var move = machines[index];
            if (move == 0 || !info.GetIsLearnTM(index))
                continue;
            var type = MoveType(move);
            var stats = MoveStatsOf(move);
            var isTm = index < TmCount;
            result.Add(new MachineMove(
                isTm ? "TM" : "HM", isTm ? index + 1 : index - TmCount + 1,
                move, MoveName(move), type, TypeName(type),
                MoveInfo.GetPP(_sav.Context, move), stats.Category, stats.Power, stats.Accuracy, DittobaseLinks.Move(_sav.Version, move),
                DescriptionCatalog.Move(move, Language)));
        }
        return result;
    }
}
