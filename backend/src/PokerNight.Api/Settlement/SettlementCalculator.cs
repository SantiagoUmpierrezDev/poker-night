namespace PokerNight.Api.Settlement;

public static class SettlementCalculator
{
    private class WorkingBalance(Guid id, decimal remaining)
    {
        public Guid Id { get; } = id;
        public decimal Remaining { get; set; } = remaining;
    }

    public static IReadOnlyList<TransferResult> Calculate(IReadOnlyList<PlayerBalance> players)
    {
        ArgumentNullException.ThrowIfNull(players);

        decimal overallBalance = players.Sum(b => b.Net);

        if (overallBalance != 0)
        {
            throw new ArgumentException($"The overall balance of the players does not sum up to 0, off by {overallBalance.ToString(System.Globalization.CultureInfo.InvariantCulture)}. Check the overall earnings again.");
        }

        var creditors = players
            .Where(p => p.Net > 0)
            .OrderByDescending(p => p.Net)
            .ThenBy(p => p.SessionPlayerId)
            .Select(p => new WorkingBalance(p.SessionPlayerId, p.Net))
            .ToList();

        var debtors = players
            .Where(p => p.Net < 0)
            .OrderBy(p => p.Net)
            .ThenBy(p => p.SessionPlayerId)
            .Select(p => new WorkingBalance(p.SessionPlayerId, Math.Abs(p.Net)))
            .ToList();

        var transfers = new List<TransferResult>();
        int d = 0, c = 0;

        while (d < debtors.Count && c < creditors.Count)
        {
            var debtor = debtors[d];
            var creditor = creditors[c];

            var amount = Math.Min(debtor.Remaining, creditor.Remaining);
            transfers.Add(new TransferResult(debtor.Id, creditor.Id, amount));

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