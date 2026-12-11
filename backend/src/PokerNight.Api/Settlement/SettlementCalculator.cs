namespace PokerNight.Api.Settlement;

public static class SettlementCalculator
{
    private class WorkingBalance(Guid id, long remaining)
    {
        public Guid Id { get; } = id;
        public long Remaining { get; set; } = remaining;
    }

    /// <summary>Above this many non-zero players the exact search (2^n memory) is skipped.</summary>
    private const int MaxExactPlayers = 18;

    /// <summary>
    /// Settles the balances with the minimum number of transfers.
    /// Min transfers = (non-zero players) - (max number of disjoint zero-sum groups), because a zero-sum
    /// group of k players can always be settled with k-1 transfers and no transfer can cross groups.
    /// The max group count is found with a bitmask DP over player subsets, O(2^n * n) time and O(2^n) memory.
    /// Beyond <see cref="MaxExactPlayers"/> players that is too costly, so we fall back to the greedy
    /// (at most n-1 transfers, not always minimal).
    /// </summary>
    public static IReadOnlyList<TransferResult> Calculate(IReadOnlyList<PlayerBalance> players)
    {
        ArgumentNullException.ThrowIfNull(players);

        decimal overallBalance = players.Sum(b => b.Net);

        if (overallBalance != 0)
        {
            throw new ArgumentException($"The overall balance of the players does not sum up to 0, off by {overallBalance.ToString(System.Globalization.CultureInfo.InvariantCulture)}. Check the overall earnings again.");
        }

        var all = players
            .Where(p => p.Net != 0)
            .OrderBy(p => p.SessionPlayerId)
            .Select(p => (p.SessionPlayerId, Cents: ToCents(p.Net)))
            .ToList();

        int n = all.Count;
        if (n == 0)
        {
            return [];
        }

        if (n > MaxExactPlayers)
        {
            return Greedy(all);
        }

        var sum = new long[1 << n];
        var dp = new byte[1 << n];
        for (int mask = 1; mask < sum.Length; mask++)
        {
            int low = System.Numerics.BitOperations.TrailingZeroCount(mask);
            sum[mask] = sum[mask & (mask - 1)] + all[low].Cents;

            byte best = 0;
            for (int i = 0; i < n; i++)
            {
                if ((mask & (1 << i)) != 0)
                {
                    best = Math.Max(best, dp[mask ^ (1 << i)]);
                }
            }
            dp[mask] = (byte)(best + (sum[mask] == 0 ? 1 : 0));
        }

        // Walk the optimal chain full -> 0; players removed between two zero-sum masks form one zero-sum group.
        var transfers = new List<TransferResult>();
        var group = new List<(Guid Id, long Cents)>();
        for (int mask = sum.Length - 1; mask != 0;)
        {
            int pick = -1;
            for (int i = 0; i < n; i++)
            {
                if ((mask & (1 << i)) != 0 && (pick < 0 || dp[mask ^ (1 << i)] > dp[mask ^ (1 << pick)]))
                {
                    pick = i;
                }
            }

            group.Add(all[pick]);
            mask ^= 1 << pick;

            if (sum[mask] == 0)
            {
                transfers.AddRange(Greedy(group));
                group.Clear();
            }
        }

        return transfers;
    }

    private static long ToCents(decimal net)
    {
        var cents = net * 100m;
        if (cents != decimal.Truncate(cents))
        {
            throw new ArgumentException($"Net {net.ToString(System.Globalization.CultureInfo.InvariantCulture)} has more than 2 decimals.");
        }

        return (long)cents;
    }

    // Largest debtor pays largest creditor (ties by id); works on cents, zero-sum input.
    private static List<TransferResult> Greedy(IEnumerable<(Guid Id, long Cents)> balances)
    {
        var list = balances.ToList();
        var creditors = list
            .Where(p => p.Cents > 0)
            .OrderByDescending(p => p.Cents)
            .ThenBy(p => p.Id)
            .Select(p => new WorkingBalance(p.Id, p.Cents))
            .ToList();

        var debtors = list
            .Where(p => p.Cents < 0)
            .OrderBy(p => p.Cents)
            .ThenBy(p => p.Id)
            .Select(p => new WorkingBalance(p.Id, -p.Cents))
            .ToList();

        var transfers = new List<TransferResult>();
        int d = 0, c = 0;

        while (d < debtors.Count && c < creditors.Count)
        {
            var debtor = debtors[d];
            var creditor = creditors[c];

            var amount = Math.Min(debtor.Remaining, creditor.Remaining);
            transfers.Add(new TransferResult(debtor.Id, creditor.Id, amount / 100m));

            debtor.Remaining -= amount;
            creditor.Remaining -= amount;

            if (debtor.Remaining == 0)
            {
                d++;
            }

            if (creditor.Remaining == 0)
            {
                c++;
            }
        }

        return transfers;
    }
}
