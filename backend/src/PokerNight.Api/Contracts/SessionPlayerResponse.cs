using PokerNight.Api.Entities;

namespace PokerNight.Api.Contracts;

public record SessionPlayerResponse(
    Guid PlayerId,
    string DisplayName,
    decimal TotalBuyIn,
    int RefillCount,
    decimal? CashOutAmount,
    decimal Adjustment,
    decimal? Net,
    IReadOnlyList<BuyInResponse> BuyIns)
{
    public static SessionPlayerResponse FromEntity(SessionPlayer sessionPlayer)
    {
        // Defensive: tracked entities may still hold voided buy-ins in the navigation.
        var active = sessionPlayer.BuyIns
            .Where(b => b.VoidedAt == null)
            .OrderBy(b => b.CreatedAt)
            .ToList();

        var total = active.Sum(b => b.Amount);
        return new(
            sessionPlayer.PlayerId,
            sessionPlayer.Player.DisplayName,
            total,
            active.Count(b => b.Kind == BuyInKind.Refill),
            sessionPlayer.CashOutAmount,
            sessionPlayer.Adjustment,
            sessionPlayer.CashOutAmount - total + sessionPlayer.Adjustment,
            active.Select(BuyInResponse.FromEntity).ToList());
    }
}
