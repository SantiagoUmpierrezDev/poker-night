using Microsoft.EntityFrameworkCore;

namespace PokerNight.Api.Entities;


public class Transfer
{
    public Guid Id { get; set; }

    public Guid SessionId { get; set; }
    public Session Session { get; set; } = null!;

    public Guid FromSessionPlayerId { get; set; }
    public SessionPlayer FromSessionPlayer { get; set; } = null!;
    public Guid ToSessionPlayerId { get; set; }
    public SessionPlayer ToSessionPlayer { get; set; } = null!;

    [Precision(12, 2)]
    public decimal Amount { get; set; }

    public DateTimeOffset? PaidAt { get; set; }
}
