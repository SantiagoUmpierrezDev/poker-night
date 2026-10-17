using Microsoft.EntityFrameworkCore;

namespace PokerNight.Api.Entities;

public class BuyIn
{
    public Guid Id { get; set; }

    public Guid SessionPlayerId { get; set; }
    public SessionPlayer SessionPlayer { get; set; } = null!;

    [Precision(12, 2)]
    public decimal Amount { get; set; }

    public BuyInKind Kind { get; set; } = BuyInKind.Initial;

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset? VoidedAt { get; set; }
}
