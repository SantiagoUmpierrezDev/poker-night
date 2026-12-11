using PokerNight.Api.Contracts;
using PokerNight.Api.Data;
using PokerNight.Api.Entities;
using PokerNight.Api.Exceptions;


namespace PokerNight.Api.Services;

public class GroupService(PokerNightDbContext db)
{
    public async Task<GroupResponse> CreateGroupAsync(CreateGroupRequest request)
    {
        var group = new Group
        {
            Id = Guid.CreateVersion7(),
            Name = request.Name,
            DefaultBuyIn = request.DefaultBuyIn,
            DefaultMaxRefills = request.DefaultMaxRefills,
            DefaultCurrency = request.DefaultCurrency,
            CreatedAt = DateTimeOffset.UtcNow
        };

        db.Groups.Add(group);
        await db.SaveChangesAsync();

        return GroupResponse.FromEntity(group);
    }

    public async Task<GroupResponse> GetGroupAsync(Guid id)
    {
        var group = await db.Groups.FindAsync(id);
        return group is null
            ? throw new NotFoundException($"Group {id} not found")
            : GroupResponse.FromEntity(group);
    }
}