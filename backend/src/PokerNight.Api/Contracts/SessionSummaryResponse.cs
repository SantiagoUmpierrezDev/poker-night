using PokerNight.Api.Entities;

namespace PokerNight.Api.Contracts;

public record SessionSummaryResponse(
    Guid Id,
    string Name,
    SessionStatus Status,
    DateTimeOffset StartedAt,
    string Currency,
    decimal TotalInBank,
    int PlayerCount);
