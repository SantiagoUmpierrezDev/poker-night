using PokerNight.Api.Entities;

namespace PokerNight.Api.Contracts;

public record GroupResponse(
    Guid Id,
    string Name,
    decimal DefaultBuyIn,
    int? DefaultMaxRefills,
    string DefaultCurrency,
    DateTimeOffset CreatedAt)
{
    public static GroupResponse FromEntity(Group group) => new(
        group.Id,
        group.Name,
        group.DefaultBuyIn,
        group.DefaultMaxRefills,
        group.DefaultCurrency,
        group.CreatedAt);
}