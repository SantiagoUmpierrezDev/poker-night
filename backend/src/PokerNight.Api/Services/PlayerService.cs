using Microsoft.EntityFrameworkCore;
using PokerNight.Api.Contracts;
using PokerNight.Api.Data;
using PokerNight.Api.Entities;
using Npgsql;
using PokerNight.Api.Exceptions;

namespace PokerNight.Api.Services;

public class PlayerService(PokerNightDbContext db)
{
    public async Task<PlayerResponse> CreatePlayerAsync(Guid groupId, CreatePlayerRequest request)
    {
        if (!await db.Groups.AnyAsync(g => g.Id == groupId))
            throw new NotFoundException($"Group {groupId} not found");

        var player = new Player
        {
            Id = Guid.CreateVersion7(),
            GroupId = groupId,
            DisplayName = request.DisplayName.Trim()
        };

        db.Players.Add(player);
        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            throw new ConflictException($"A player named '{player.DisplayName}' already exists in this group");
        }

        return PlayerResponse.FromEntity(player);
    }

    public async Task<IReadOnlyList<PlayerResponse>> GetPlayersAsync(Guid groupId)
    {
        if (!await db.Groups.AnyAsync(g => g.Id == groupId))
            throw new NotFoundException($"Group {groupId} not found");

        var players = await db.Players
            .AsNoTracking()
            .Where(p => p.GroupId == groupId && !p.Archived)
            .OrderBy(p => p.DisplayName)
            .ToListAsync();

        return players.Select(PlayerResponse.FromEntity).ToList();
    }
}
