using PokerNight.Api.Settlement;

namespace PokerNight.Tests;

public class DiscrepancySplitterTests
{
    private static Guid Id(int n) => new(n, 0, 0, [0, 0, 0, 0, 0, 0, 0, 0]);

    [Fact]
    public void MissingTen_AcrossThree_WinnerAbsorbsLeastExtra()
    {
        var nets = new PlayerBalance[] { new(Id(1), 140m), new(Id(2), -50m), new(Id(3), -100m) };
        var adj = DiscrepancySplitter.Split(nets);
        Assert.Equal(3.33m, adj[Id(1)]);
        Assert.Equal(3.33m, adj[Id(2)]);
        Assert.Equal(3.34m, adj[Id(3)]);
        Assert.Equal(10m, adj.Values.Sum());
    }

    [Fact]
    public void SurplusTen_AcrossThree_WinnerGetsLowestAdjustment()
    {
        var nets = new PlayerBalance[] { new(Id(1), 160m), new(Id(2), -50m), new(Id(3), -100m) };
        var adj = DiscrepancySplitter.Split(nets);
        Assert.Equal(-3.34m, adj[Id(1)]);
        Assert.Equal(-3.33m, adj[Id(2)]);
        Assert.Equal(-3.33m, adj[Id(3)]);
        Assert.Equal(-10m, adj.Values.Sum());
    }

    [Fact]
    public void ExactDivision_EqualShares()
    {
        var nets = new PlayerBalance[] { new(Id(1), 50m), new(Id(2), -20m), new(Id(3), -42m) };
        Assert.All(DiscrepancySplitter.Split(nets).Values, v => Assert.Equal(4m, v));
    }

    [Fact]
    public void Ties_BrokenBySessionPlayerIdAscending()
    {
        // sum 0.02 over 3 players: one extra cent, goes to the lowest net with the lowest id
        var adj = DiscrepancySplitter.Split([new(Id(2), 0m), new(Id(1), 0m), new(Id(3), 0.02m)]);
        Assert.Equal(0m, adj[Id(1)]);
        Assert.Equal(-0.01m, adj[Id(2)]);
        Assert.Equal(-0.01m, adj[Id(3)]);
    }

    [Fact]
    public void Throws_OnEmpty_AndSubCentNets()
    {
        Assert.Throws<ArgumentException>(() => DiscrepancySplitter.Split([]));
        Assert.Throws<ArgumentException>(() => DiscrepancySplitter.Split([new(Id(1), 0.005m)]));
    }

    [Fact]
    public void Random_AdjustedNetsSumToZero_AndSharesDifferByAtMostOneCent()
    {
        var rng = new Random(12345);
        for (var i = 0; i < 200; i++)
        {
            var nets = Enumerable.Range(1, rng.Next(2, 11))
                .Select(n => new PlayerBalance(Id(n), rng.Next(-100000, 100001) / 100m)).ToList();
            var adj = DiscrepancySplitter.Split(nets);

            Assert.Equal(0m, nets.Sum(p => p.Net + adj[p.SessionPlayerId]));
            Assert.True(adj.Values.Max() - adj.Values.Min() <= 0.01m);
        }
    }
}
