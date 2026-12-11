namespace PokerNight.Api.Settlement;

public record PlayerBalance(Guid SessionPlayerId, decimal Net);
