namespace PokerNight.Api.Contracts;

public record PlayerStatsResponse(Guid PlayerId, string DisplayName, int Games, decimal Net, int Wins, decimal? BiggestWin);

public record CurrencyStatsResponse(string Currency, int Games, IReadOnlyList<PlayerStatsResponse> Players);
