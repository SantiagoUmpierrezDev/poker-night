using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace PokerNight.Api.Entities;

public class Group
{
    public Guid Id { get; set; }

    [MaxLength(50)]
    public string Name { get; set; } = string.Empty;

    [Precision(12, 2)]
    public decimal DefaultBuyIn { get; set; }

    public int? DefaultMaxRefills { get; set; }

    [MaxLength(3)]
    public string DefaultCurrency { get; set; } = "UYU";

    public DateTimeOffset CreatedAt { get; set; }

    public List<Player> Players { get; set; } = [];

    public List<Session> Sessions { get; set; } = [];
}
