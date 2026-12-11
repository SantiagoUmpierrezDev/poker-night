using PokerNight.Api.Entities;

namespace PokerNight.Api.Contracts;

public record SessionPlayerResponse(
    Guid PlayerId,
    string DisplayName,
    decimal TotalBuyIn,
    int RefillCount,
    IReadOnlyList<BuyInResponse> BuyIns)
{
    public static SessionPlayerResponse FromEntity(SessionPlayer sessionPlayer)
    {
        // Defensive: tracked entities may still hold voided buy-ins in the navigation.
        var active = sessionPlayer.BuyIns
            .Where(b => b.VoidedAt == null)
            .OrderBy(b => b.CreatedAt)
            .ToList();

        return new(
            sessionPlayer.PlayerId,
            sessionPlayer.Player.DisplayName,
            active.Sum(b => b.Amount),
            active.Count(b => b.Kind == BuyInKind.Refill),
            active.Select(BuyInResponse.FromEntity).ToList());
    }
}
