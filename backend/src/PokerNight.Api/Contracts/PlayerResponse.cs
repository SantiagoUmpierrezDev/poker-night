using PokerNight.Api.Entities;

namespace PokerNight.Api.Contracts;

public record PlayerResponse(Guid Id, Guid GroupId, string DisplayName, bool Archived)
{
    public static PlayerResponse FromEntity(Player player) => new(
        player.Id,
        player.GroupId,
        player.DisplayName,
        player.Archived);
}
