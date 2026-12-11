using PokerNight.Api.Settlement;
namespace PokerNight.Tests;

public class SettlementCalculatorTests
{

    [Fact]
    public void Calculate_AllNetsZero_ReturnsNoTransfers()
    {
        // Arrange
        var player1 = Guid.NewGuid();
        var player2 = Guid.NewGuid();
        var player3 = Guid.NewGuid();
        var player4 = Guid.NewGuid();
        var balances = new List<PlayerBalance>
        {
            new(player1, 0m),
            new(player2, 0m),
            new(player3, 0m),
            new(player4, 0m)
        };

        // Act
        var transfers = SettlementCalculator.Calculate(balances);

        // Assert
        Assert.Empty(transfers);
        AssertEveryoneSettled(balances, transfers);
    }

    [Fact]
    public void Calculate_EmptyList_ReturnsNoTransfers()
    {
        //Arrange 
        var balances = new List<PlayerBalance>();

        // Act
        var transfers = SettlementCalculator.Calculate(balances);

        // Assert
        Assert.Empty(transfers);
    }

    [Fact]
    public void Calculate_Null_ThrowsArgumentNullException()
    {
        // Act & Assert
        Assert.Throws<ArgumentNullException>(() => SettlementCalculator.Calculate(null!));
    }

    [Fact]
    public void Calculate_NetsDoNotSumUpToZero_ThrowsArgumentException()
    {
        // Arrange
        var winner = Guid.NewGuid();
        var loser = Guid.NewGuid();
        var balances = new List<PlayerBalance>
        {
            new(winner, 500m),
            new(loser, -250m)
        };

        // Act & Assert
        Assert.Throws<ArgumentException>(() => SettlementCalculator.Calculate(balances));
    }

    [Fact]
    public void Calculate_OneWinnerMultipleLosers_ReturnsThreeTransfersToTheSamePerson()
    {
        // Arrange
        var winner = Guid.NewGuid();
        var loser1 = Guid.NewGuid();
        var loser2 = Guid.NewGuid();
        var loser3 = Guid.NewGuid();
        var balances = new List<PlayerBalance>
        {
            new(winner, 500m),
            new(loser1, -250m),
            new(loser2, -100m),
            new(loser3, -150m)
        };

        // Act
        var transfers = SettlementCalculator.Calculate(balances);

        // Assert
        Assert.Equal(3, transfers.Count);
        Assert.Contains(new TransferResult(loser1, winner, 250m), transfers);
        Assert.Contains(new TransferResult(loser2, winner, 100m), transfers);
        Assert.Contains(new TransferResult(loser3, winner, 150m), transfers);
        AssertEveryoneSettled(balances, transfers);
    }

    [Fact]
    public void Calculate_MultipleWinnersMultipleLosers_SettlesEveryoneInAtMostNMinusOneTransfers()
    {
        // Arrange
        var winner1 = Guid.NewGuid();
        var winner2 = Guid.NewGuid();
        var loser1 = Guid.NewGuid();
        var loser2 = Guid.NewGuid();
        var loser3 = Guid.NewGuid();
        var balances = new List<PlayerBalance>
        {
            new(winner1, 500m),
            new(winner2, 180m),
            new(loser1, -250m),
            new(loser2, -220m),
            new(loser3, -210m)
        };

        // Act
        var transfers = SettlementCalculator.Calculate(balances);

        // Assert
        Assert.InRange(transfers.Count, 1, balances.Count - 1);
        Assert.All(transfers, t => Assert.True(t.Amount > 0));
        AssertEveryoneSettled(balances, transfers);
    }

    [Fact]
    public void Calculate_PlayersSettleSimultaneouslyMidway_SkipsZeroTransfers()
    {
        // Arrange
        var winner1 = Guid.NewGuid();
        var winner2 = Guid.NewGuid();
        var loser1 = Guid.NewGuid();
        var loser2 = Guid.NewGuid();
        var balances = new List<PlayerBalance>
        {
            new(winner1, 100m),
            new(winner2, 50m),
            new(loser1, -100m),
            new(loser2, -50m)
        };

        // Act
        var transfers = SettlementCalculator.Calculate(balances);

        // Assert
        Assert.Contains(new TransferResult(loser1, winner1, 100m), transfers);
        Assert.Contains(new TransferResult(loser2, winner2, 50m), transfers);
        Assert.Equal(2, transfers.Count);
        Assert.All(transfers, t => Assert.True(t.Amount > 0));
        AssertEveryoneSettled(balances, transfers);
    }

    [Fact]
    public void Calculate_AmountsWithCents_SettlesExactlyToTheCent()
    {
        // Arrange
        var winner1 = Guid.NewGuid();
        var winner2 = Guid.NewGuid();
        var loser = Guid.NewGuid();
        var balances = new List<PlayerBalance>
        {
            new(winner1, 33.33m),
            new(winner2, 33.34m),
            new(loser, -66.67m),
        };

        // Act
        var transfers = SettlementCalculator.Calculate(balances);

        // Assert
        Assert.Contains(new TransferResult(loser, winner1, 33.33m), transfers);
        Assert.Contains(new TransferResult(loser, winner2, 33.34m), transfers);
        Assert.InRange(transfers.Count, 1, balances.Count - 1);
        Assert.All(transfers, t => Assert.True(t.Amount > 0));
        AssertEveryoneSettled(balances, transfers);
    }

    private static List<PlayerBalance> FromCents(params long[] cents) =>
        cents.Select(c => new PlayerBalance(Guid.NewGuid(), c / 100m)).ToList();

    [Fact]
    public void Calculate_GreedyCounterexample_UsesThreeTransfers()
    {
        var balances = FromCents(700, 500, -500, -400, -300);

        var transfers = SettlementCalculator.Calculate(balances);

        Assert.Equal(3, transfers.Count);
        AssertEveryoneSettled(balances, transfers);
    }

    [Fact]
    public void Calculate_PairsAndTriple_UsesFourTransfers()
    {
        var balances = FromCents(1000, -1000, 300, -300, 600, -200, -400);

        var transfers = SettlementCalculator.Calculate(balances);

        Assert.Equal(4, transfers.Count);
        AssertEveryoneSettled(balances, transfers);
    }

    [Fact]
    public void Calculate_SameInputInDifferentOrder_ReturnsIdenticalTransfers()
    {
        var balances = FromCents(700, 500, -500, -400, -300, 1000, -1000, 0);
        var shuffled = balances.OrderBy(_ => Guid.NewGuid()).ToList();

        Assert.Equal(SettlementCalculator.Calculate(balances), SettlementCalculator.Calculate(shuffled));
    }

    [Fact]
    public void Calculate_RandomCases_AreMinimalAndNeverWorseThanGreedy()
    {
        var rng = new Random(12345);
        for (int run = 0; run < 500; run++)
        {
            int n = rng.Next(2, 10);
            var cents = new long[n];
            for (int i = 0; i < n - 1; i++)
            {
                cents[i] = rng.Next(-50000, 50001);
            }
            cents[n - 1] = -cents.Sum();
            var balances = FromCents(cents);

            var transfers = SettlementCalculator.Calculate(balances);

            AssertEveryoneSettled(balances, transfers);
            Assert.All(transfers, t => Assert.True(t.Amount > 0));
            Assert.True(transfers.Count <= GreedyCount(cents));
            if (n <= 8)
            {
                var nonZero = cents.Where(c => c != 0).ToArray();
                Assert.Equal(nonZero.Length - MaxGroups(nonZero), transfers.Count);
            }
        }
    }

    // Independent brute force: pick the zero-sum group containing the first player, recurse on the rest.
    private static int MaxGroups(long[] cents)
    {
        var remaining = Enumerable.Range(0, cents.Length).ToList();
        return Best(remaining);

        int Best(List<int> rest)
        {
            if (rest.Count == 0) return 0;
            int first = rest[0];
            var others = rest.Skip(1).ToList();
            int best = 0;
            for (int bits = 0; bits < (1 << others.Count); bits++)
            {
                long s = cents[first];
                var left = new List<int>();
                for (int j = 0; j < others.Count; j++)
                {
                    if ((bits & (1 << j)) != 0) s += cents[others[j]]; else left.Add(others[j]);
                }
                // A group is valid only if it sums to zero; the rest must be partitionable into zero-sum groups.
                if (s == 0 && (left.Count == 0 || left.Sum(i => cents[i]) == 0))
                {
                    best = Math.Max(best, 1 + Best(left));
                }
            }
            return best;
        }
    }

    private static int GreedyCount(long[] cents)
    {
        var debts = cents.Where(c => c < 0).Select(c => -c).OrderByDescending(c => c).ToList();
        var credits = cents.Where(c => c > 0).OrderByDescending(c => c).ToList();
        int d = 0, k = 0, count = 0;
        while (d < debts.Count && k < credits.Count)
        {
            var amount = Math.Min(debts[d], credits[k]);
            debts[d] -= amount;
            credits[k] -= amount;
            count++;
            if (debts[d] == 0) d++;
            if (credits[k] == 0) k++;
        }
        return count;
    }

    [Fact]
    public void Calculate_MoreThanExactLimit_FallsBackToGreedyAndSettles()
    {
        var rng = new Random(777);
        var cents = new long[25];
        for (int i = 0; i < 24; i++)
        {
            cents[i] = rng.Next(-50000, 50001);
        }
        cents[24] = -cents.Sum();
        var balances = FromCents(cents);

        var transfers = SettlementCalculator.Calculate(balances);

        Assert.True(transfers.Count <= 24);
        AssertEveryoneSettled(balances, transfers);
    }

    [Fact]
    public void Calculate_NetWithThreeDecimals_ThrowsArgumentException()
    {
        var balances = new List<PlayerBalance>
        {
            new(Guid.NewGuid(), 1.005m),
            new(Guid.NewGuid(), -1.005m)
        };

        Assert.Throws<ArgumentException>(() => SettlementCalculator.Calculate(balances));
    }

    private static void AssertEveryoneSettled(
        IReadOnlyList<PlayerBalance> balances,
        IReadOnlyList<TransferResult> transfers)
    {
        // Initial net for each player: id => net
        var remaining = balances.ToDictionary(b => b.SessionPlayerId, b => b.Net);

        // Apply each transfer
        foreach (var t in transfers)
        {
            remaining[t.FromSessionPlayerId] += t.Amount;
            remaining[t.ToSessionPlayerId] -= t.Amount;
        }

        // Everyones net should be 0
        Assert.All(remaining.Values, saldo => Assert.Equal(0m, saldo));
    }
}
