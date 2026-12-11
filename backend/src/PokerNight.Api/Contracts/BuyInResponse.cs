using PokerNight.Api.Entities;

namespace PokerNight.Api.Contracts;

public record BuyInResponse(Guid Id, BuyInKind Kind, decimal Amount, DateTimeOffset CreatedAt)
{
    public static BuyInResponse FromEntity(BuyIn buyIn) => new(
        buyIn.Id,
        buyIn.Kind,
        buyIn.Amount,
        buyIn.CreatedAt);
}
