namespace PokeManager.Core.Battle;

public static class MatchupTier
{
    public const string Favorable = "favorable";
    public const string Neutral = "neutral";
    public const string Unfavorable = "unfavorable";
}

/// <summary>A move known by a party member, with its type resolved.</summary>
public sealed record KnownMove(int Id, int Type, MoveStats Stats);

/// <summary>The best move of a member against the target.</summary>
public sealed record BestMove(KnownMove Move, bool Stab, double Effectiveness, double Score);

public sealed record MatchupResult(BestMove? Best, double OffenseScore, double DefenseFactor, double Score, string Tier);

/// <summary>Scores how well a party member fares against a target from their types and the member's moves.</summary>
public sealed class MatchupCalculator(TypeChart chart)
{
    /// <summary>Defense factor 0 (the target cannot hurt the member with its own types) counts as this.</summary>
    private const double ImmuneDefenseFactor = 0.25;

    public MatchupResult Evaluate(IReadOnlyList<int> targetTypes, IReadOnlyList<int> memberTypes, IEnumerable<KnownMove> moves)
    {
        BestMove? best = null;
        foreach (var move in moves)
        {
            if (!move.Stats.IsDamaging)
                continue;
            var stab = memberTypes.Contains(move.Type);
            var effectiveness = chart.Effectiveness(move.Type, targetTypes);
            var score = move.Stats.Power * (stab ? 1.5 : 1.0) * effectiveness;
            if (best is null || score > best.Score)
                best = new BestMove(move, stab, effectiveness, score);
        }

        var offense = best?.Score ?? 0;
        var defense = targetTypes.Count == 0 ? 1 : targetTypes.Max(t => chart.Effectiveness(t, memberTypes));
        var score2 = offense / (defense == 0 ? ImmuneDefenseFactor : defense);
        return new MatchupResult(best, offense, defense, score2, Classify(best, offense, defense));
    }

    private static string Classify(BestMove? best, double offense, double defense)
    {
        var effectiveness = best?.Effectiveness ?? 0;
        if (offense == 0 || effectiveness < 1 || (defense >= 2 && effectiveness <= 1))
            return MatchupTier.Unfavorable;
        return effectiveness >= 2 && defense <= 1 ? MatchupTier.Favorable : MatchupTier.Neutral;
    }
}
