using PKHeX.Core;
using PokeManager.Core.Battle;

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
                throw new SaveSessionException("Esa especie no existe en este juego.");

            level = StatCalculator.ClampLevel(level);
            var options = BuildSpeciesOptions((ushort)species, (byte)Math.Clamp(form, 0, byte.MaxValue));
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
                options.Forms);

            var calculator = new MatchupCalculator(TypeChart.ForGeneration(_sav.Generation));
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
            ? new MatchupMove(b.Move.Id, Name(_strings.movelist, b.Move.Id), b.Move.Type, TypeName(b.Move.Type),
                b.Move.Stats.Power, b.Stab, b.Effectiveness, b.Score)
            : null;

        var entry = new MatchupEntry(
            slot, pk.Species, Name(_strings.specieslist, pk.Species), pk.Form, pk.Nickname,
            SpriteSources.PokemonKey(pk.Species, pk.Form, pk.IsShiny, false, _sav.Context),
            pk.CurrentLevel, types, best, result.OffenseScore, result.DefenseFactor, result.Score, result.Tier);
        return (entry, result.Score);
    }
}
