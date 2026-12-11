using PokerNight.Api.Entities;

namespace PokerNight.Api.Contracts;

public record TransferResponse(
    Guid Id,
    Guid FromPlayerId,
    string FromDisplayName,
    Guid ToPlayerId,
    string ToDisplayName,
    decimal Amount,
    DateTimeOffset? PaidAt)
{
    public static TransferResponse FromEntity(Transfer t, IReadOnlyDictionary<Guid, SessionPlayer> byId)
    {
        var from = byId[t.FromSessionPlayerId];
        var to = byId[t.ToSessionPlayerId];
        return new(t.Id, from.PlayerId, from.Player.DisplayName, to.PlayerId, to.Player.DisplayName, t.Amount, t.PaidAt);
    }
}
