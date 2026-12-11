namespace PokerNight.Api.Settlement;

public record TransferResult(Guid FromSessionPlayerId, Guid ToSessionPlayerId, decimal Amount);
