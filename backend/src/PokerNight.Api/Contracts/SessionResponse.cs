using PokerNight.Api.Entities;

namespace PokerNight.Api.Contracts;

public record SessionResponse(
    Guid Id,
    Guid GroupId,
    string Name,
    decimal BuyInAmount,
    int? MaxRefills,
    string Currency,
    SessionStatus Status,
    DateTimeOffset StartedAt,
    decimal TotalInBank,
    IReadOnlyList<SessionPlayerResponse> Players)
{
    public static SessionResponse FromEntity(Session session)
    {
        var players = session.SessionPlayer
            .Select(SessionPlayerResponse.FromEntity)
            .OrderBy(p => p.DisplayName)
            .ToList();

        return new(
            session.Id,
            session.GroupId,
            session.Name,
            session.BuyInAmount,
            session.MaxRefills,
            session.Currency,
            session.Status,
            session.StartedAt,
            players.Sum(p => p.TotalBuyIn),
            players);
    }
}
