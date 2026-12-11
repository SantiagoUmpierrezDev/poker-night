namespace PokerNight.Api.Settlement;

public static class DiscrepancySplitter
{
    public static IReadOnlyDictionary<Guid, decimal> Split(IReadOnlyList<PlayerBalance> rawNets)
    {
        ArgumentNullException.ThrowIfNull(rawNets);
        if (rawNets.Count == 0) throw new ArgumentException("At least one player is required.", nameof(rawNets));

        var sumCents = rawNets.Sum(p => p.Net) * 100;
        if (sumCents != decimal.Truncate(sumCents)) throw new ArgumentException("Nets must be multiples of 0.01.", nameof(rawNets));

        var n = rawNets.Count;
        var q = Math.DivRem(-(long)sumCents, n, out var r);
        if (r < 0) { q--; r += n; }

        // The r leftover cents go to the lowest raw nets first, so the biggest winner absorbs the rounding.
        var result = new Dictionary<Guid, decimal>(n);
        var i = 0;
        foreach (var p in rawNets.OrderBy(p => p.Net).ThenBy(p => p.SessionPlayerId))
            result[p.SessionPlayerId] = (q + (i++ < r ? 1 : 0)) / 100m;
        return result;
    }
}
