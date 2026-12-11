using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace PokerNight.Api.Entities;

public class Session
{
    public Guid Id { get; set; }

    public Guid GroupId { get; set; }
    public Group Group { get; set; } = null!;

    [MaxLength(50)]
    public string Name { get; set; } = string.Empty;

    [Precision(12, 2)]
    public decimal BuyInAmount { get; set; }

    public int? MaxRefills { get; set; }

    [MaxLength(3)]
    public string Currency { get; set; } = "UYU";

    public SessionStatus Status { get; set; } = SessionStatus.Open;

    public DateTimeOffset StartedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public DateTimeOffset? SettledAt { get; set; }
    public DateTimeOffset? ClosedAt { get; set; }

    public List<SessionPlayer> SessionPlayer { get; set; } = [];

    public List<Transfer> Transfers { get; set; } = [];

    // Npgsql maps [Timestamp] uint to the xmin system column (concurrency token).
    [Timestamp]
    public uint Version { get; set; }
}
