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
