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
    IReadOnlyList<SessionPlayerResponse> Players,
    DateTimeOffset? SettledAt,
    DateTimeOffset? ClosedAt,
    decimal? TotalCashOut,
    decimal? Difference,
    IReadOnlyList<TransferResponse> Transfers,
    DateTimeOffset UpdatedAt)
{
    public static SessionResponse FromEntity(Session session)
    {
        var players = session.SessionPlayer
            .Select(SessionPlayerResponse.FromEntity)
            .OrderBy(p => p.DisplayName)
            .ToList();

        var cashOuts = players.Where(p => p.CashOutAmount is not null).ToList();
        decimal? totalCashOut = cashOuts.Count == 0 ? null : cashOuts.Sum(p => p.CashOutAmount);
        var totalInBank = players.Sum(p => p.TotalBuyIn);
        var byId = session.SessionPlayer.ToDictionary(sp => sp.Id);

        return new(
            session.Id,
            session.GroupId,
            session.Name,
            session.BuyInAmount,
            session.MaxRefills,
            session.Currency,
            session.Status,
            session.StartedAt,
            totalInBank,
            players,
            session.SettledAt,
            session.ClosedAt,
            totalCashOut,
            cashOuts.Count == players.Count ? totalCashOut - totalInBank : null,
            session.Transfers.OrderBy(t => t.Id).Select(t => TransferResponse.FromEntity(t, byId)).ToList(),
            session.UpdatedAt);
    }
}
