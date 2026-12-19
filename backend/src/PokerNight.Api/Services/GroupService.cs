using Microsoft.EntityFrameworkCore;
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
            CreatedAt = Clock.UtcNow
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

    public async Task<GroupResponse> RenameGroupAsync(Guid id, string name)
    {
        var group = await db.Groups.FindAsync(id)
            ?? throw new NotFoundException($"Group {id} not found");
        group.Name = name.Trim();
        await db.SaveChangesAsync();
        return GroupResponse.FromEntity(group);
    }

    public async Task<IReadOnlyList<CurrencyStatsResponse>> GetStatsAsync(Guid groupId)
    {
        if (!await db.Groups.AnyAsync(g => g.Id == groupId))
            throw new NotFoundException($"Group {groupId} not found");

        // One query: a net per (session, player), same formula as SessionPlayerResponse.
        var rows = await db.SessionPlayers
            .AsNoTracking()
            .Where(sp => sp.Session.GroupId == groupId
                && (sp.Session.Status == SessionStatus.Settled || sp.Session.Status == SessionStatus.Closed))
            .Select(sp => new
            {
                sp.SessionId,
                sp.Session.Currency,
                sp.PlayerId,
                sp.Player.DisplayName,
                Net = (sp.CashOutAmount ?? 0m)
                    - (sp.BuyIns.Where(b => b.VoidedAt == null).Sum(b => (decimal?)b.Amount) ?? 0m)
                    + sp.Adjustment
            })
            .ToListAsync();

        return rows
            .GroupBy(r => r.Currency)
            .OrderBy(c => c.Key, StringComparer.Ordinal)
            .Select(c => new CurrencyStatsResponse(
                c.Key,
                c.Select(r => r.SessionId).Distinct().Count(),
                c.GroupBy(r => r.PlayerId)
                    .Select(p => new PlayerStatsResponse(
                        p.Key,
                        p.First().DisplayName,
                        p.Count(),
                        p.Sum(r => r.Net),
                        p.Count(r => r.Net > 0),
                        p.Where(r => r.Net > 0).Select(r => (decimal?)r.Net).Max()))
                    .OrderByDescending(p => p.Net).ThenBy(p => p.DisplayName, StringComparer.CurrentCultureIgnoreCase)
                    .ToList()))
            .ToList();
    }
}
