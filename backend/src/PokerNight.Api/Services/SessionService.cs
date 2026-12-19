using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using PokerNight.Api.Contracts;
using PokerNight.Api.Data;
using PokerNight.Api.Entities;
using PokerNight.Api.Exceptions;
using PokerNight.Api.Settlement;

namespace PokerNight.Api.Services;

public class SessionService(PokerNightDbContext db)
{
    public async Task<SessionResponse> StartSessionAsync(Guid groupId, StartSessionRequest request)
    {
        var group = await db.Groups.FindAsync(groupId)
            ?? throw new NotFoundException($"Group {groupId} not found");

        var ids = request.PlayerIds.Distinct().ToList();

        var players = await db.Players
            .Where(p => p.GroupId == groupId && !p.Archived && ids.Contains(p.Id))
            .ToListAsync();

        var missing = ids.Except(players.Select(p => p.Id)).ToList();
        if (missing.Count > 0)
            throw new NotFoundException($"Players not found in group: {string.Join(", ", missing)}");

        var now = Clock.UtcNow;
        var name = request.Name?.Trim();
        var session = new Session
        {
            Id = Guid.CreateVersion7(),
            GroupId = groupId,
            Name = string.IsNullOrEmpty(name) ? "Partida" : name, // the frontend sends the name with the host's local date; the server doesn't know the time zone (UTC date would be the next day for night games in UYT)
            BuyInAmount = request.BuyInAmount ?? group.DefaultBuyIn,
            MaxRefills = request.UnlimitedRefills ? null : request.MaxRefills ?? group.DefaultMaxRefills,
            Currency = request.Currency ?? group.DefaultCurrency,
            Status = SessionStatus.Open,
            StartedAt = now,
            UpdatedAt = now
        };

        foreach (var player in players)
            session.SessionPlayer.Add(NewSessionPlayer(session.Id, player, session.BuyInAmount));

        db.Sessions.Add(session);
        await db.SaveChangesAsync();

        return SessionResponse.FromEntity(session);
    }

    public async Task<SessionResponse> GetSessionAsync(Guid id)
        => SessionResponse.FromEntity(await LoadSessionAsync(id));

    public async Task<IReadOnlyList<SessionSummaryResponse>> GetGroupSessionsAsync(Guid groupId)
    {
        if (!await db.Groups.AnyAsync(g => g.Id == groupId))
            throw new NotFoundException($"Group {groupId} not found");

        return await db.Sessions
            .AsNoTracking()
            .Where(s => s.GroupId == groupId)
            .OrderByDescending(s => s.StartedAt)
            .Select(s => new SessionSummaryResponse(
                s.Id,
                s.Name,
                s.Status,
                s.StartedAt,
                s.Currency,
                s.SessionPlayer.SelectMany(sp => sp.BuyIns).Where(b => b.VoidedAt == null).Sum(b => (decimal?)b.Amount) ?? 0m,
                s.SessionPlayer.Count))
            .ToListAsync();
    }

    public async Task<SessionResponse> AddPlayerAsync(Guid sessionId, Guid playerId)
    {
        var session = await LoadSessionAsync(sessionId);
        EnsureOpen(session);

        var player = await db.Players
            .SingleOrDefaultAsync(p => p.Id == playerId && p.GroupId == session.GroupId && !p.Archived)
            ?? throw new NotFoundException($"Player {playerId} not found in group");

        if (session.SessionPlayer.Any(sp => sp.PlayerId == playerId))
            throw new ConflictException("Player already in session");

        // Explicit Add: a pre-set Guid key on an entity discovered via a navigation would be inferred as existing -> UPDATE.
        db.SessionPlayers.Add(NewSessionPlayer(session.Id, player, session.BuyInAmount));
        session.UpdatedAt = Clock.UtcNow;
        try
        {
            await SaveSessionChangesAsync();
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            throw new ConflictException("Player already in session");
        }

        return SessionResponse.FromEntity(session);
    }

    // For a mistaken late join: only a player with just the initial buy-in and no cash-out, never below 2 players.
    public async Task<SessionResponse> RemovePlayerAsync(Guid sessionId, Guid playerId)
    {
        var session = await LoadSessionAsync(sessionId);
        EnsureOpen(session);

        var sessionPlayer = session.SessionPlayer.SingleOrDefault(sp => sp.PlayerId == playerId)
            ?? throw new NotFoundException($"Player {playerId} is not in this session");

        if (sessionPlayer.BuyIns.Any(b => b.Kind != BuyInKind.Initial) || sessionPlayer.CashOutAmount is not null)
            throw new ConflictException("Can't remove a player who already has refills or a cash-out");
        if (session.SessionPlayer.Count <= 2)
            throw new ConflictException("A game needs at least 2 players");

        session.SessionPlayer.Remove(sessionPlayer);
        db.SessionPlayers.Remove(sessionPlayer); // BuyIns (incl. voided) go via FK cascade
        session.UpdatedAt = Clock.UtcNow;
        await SaveSessionChangesAsync();

        return SessionResponse.FromEntity(session);
    }

    public async Task<SessionResponse> AddRefillAsync(Guid sessionId, Guid playerId)
    {
        var session = await LoadSessionAsync(sessionId);
        EnsureOpen(session);

        var sessionPlayer = session.SessionPlayer.SingleOrDefault(sp => sp.PlayerId == playerId)
            ?? throw new NotFoundException($"Player {playerId} is not in this session");

        // MaxRefills is informational only: not enforced.
        db.BuyIns.Add(NewBuyIn(sessionPlayer, session.BuyInAmount, BuyInKind.Refill));
        session.UpdatedAt = Clock.UtcNow;
        await SaveSessionChangesAsync();

        return SessionResponse.FromEntity(session);
    }

    public async Task<SessionResponse> VoidBuyInAsync(Guid sessionId, Guid buyInId)
    {
        var session = await LoadSessionAsync(sessionId);
        EnsureOpen(session);

        // Includes already-voided buy-ins (the filtered include hides them).
        var buyIn = await db.BuyIns
            .SingleOrDefaultAsync(b => b.Id == buyInId && b.SessionPlayer.SessionId == sessionId)
            ?? throw new NotFoundException($"Buy-in {buyInId} not found in this session");

        if (buyIn.Kind == BuyInKind.Initial)
            throw new ConflictException("The initial buy-in can't be voided");

        // Idempotent: a double tap on Undo keeps the original voided_at.
        if (buyIn.VoidedAt is null)
        {
            buyIn.VoidedAt = session.UpdatedAt = Clock.UtcNow;
            await SaveSessionChangesAsync();
        }

        return SessionResponse.FromEntity(await LoadSessionAsync(sessionId));
    }

    public async Task<SessionResponse> SetCashOutsAsync(Guid sessionId, SetCashOutsRequest request)
    {
        var session = await LoadSessionAsync(sessionId);
        EnsureOpen(session);

        foreach (var entry in request.CashOuts)
        {
            var sp = session.SessionPlayer.SingleOrDefault(x => x.PlayerId == entry.PlayerId)
                ?? throw new NotFoundException($"Player {entry.PlayerId} is not in this session");
            sp.CashOutAmount = entry.Amount;
        }

        session.UpdatedAt = Clock.UtcNow;
        await SaveSessionChangesAsync();
        return SessionResponse.FromEntity(session);
    }

    public async Task<SessionResponse> SettleAsync(Guid sessionId, SettleRequest request)
    {
        var session = await LoadSessionAsync(sessionId);
        EnsureOpen(session);

        var missing = session.SessionPlayer.Where(sp => sp.CashOutAmount is null).Select(sp => sp.Player.DisplayName).Order().ToList();
        if (missing.Count > 0)
            throw new ConflictException($"Missing cash-outs for: {string.Join(", ", missing)}");

        var rawNets = session.SessionPlayer
            .Select(sp => new PlayerBalance(sp.Id, sp.CashOutAmount!.Value - sp.BuyIns.Where(b => b.VoidedAt == null).Sum(b => b.Amount)))
            .ToList();

        var difference = rawNets.Sum(p => p.Net);
        if (difference != 0 && !request.AcceptDiscrepancy)
            throw new ConflictException($"Cash-outs differ from buy-ins by {difference.ToString("0.00", CultureInfo.InvariantCulture)}. Recount or settle with acceptDiscrepancy.");

        var adjustments = difference == 0 ? new Dictionary<Guid, decimal>() : DiscrepancySplitter.Split(rawNets);
        foreach (var sp in session.SessionPlayer)
            sp.Adjustment = adjustments.GetValueOrDefault(sp.Id);

        var finalNets = rawNets.Select(p => p with { Net = p.Net + adjustments.GetValueOrDefault(p.SessionPlayerId) }).ToList();
        db.Transfers.AddRange(SettlementCalculator.Calculate(finalNets).Select(t => new Transfer
        {
            Id = Guid.CreateVersion7(),
            SessionId = session.Id,
            FromSessionPlayerId = t.FromSessionPlayerId,
            ToSessionPlayerId = t.ToSessionPlayerId,
            Amount = t.Amount
        }));

        session.Status = SessionStatus.Settled;
        session.SettledAt = session.UpdatedAt = Clock.UtcNow;
        await SaveSessionChangesAsync();

        return SessionResponse.FromEntity(session);
    }

    public async Task<SessionResponse> SetTransferPaidAsync(Guid sessionId, Guid transferId, bool paid)
    {
        var session = await LoadSessionAsync(sessionId);
        if (session.Status is not (SessionStatus.Settled or SessionStatus.Closed))
            throw new ConflictException("Session is not settled");

        var transfer = session.Transfers.SingleOrDefault(t => t.Id == transferId)
            ?? throw new NotFoundException($"Transfer {transferId} not found in this session");

        transfer.PaidAt = paid ? transfer.PaidAt ?? Clock.UtcNow : null;
        session.UpdatedAt = Clock.UtcNow;
        await SaveSessionChangesAsync();
        return SessionResponse.FromEntity(session);
    }

    public async Task<SessionResponse> CloseAsync(Guid sessionId)
    {
        var session = await LoadSessionAsync(sessionId);
        EnsureSettled(session);

        session.Status = SessionStatus.Closed;
        session.ClosedAt = session.UpdatedAt = Clock.UtcNow;
        await SaveSessionChangesAsync();
        return SessionResponse.FromEntity(session);
    }

    public async Task<SessionResponse> ReopenAsync(Guid sessionId)
    {
        var session = await LoadSessionAsync(sessionId);
        EnsureSettled(session);

        if (session.Transfers.Any(t => t.PaidAt is not null))
            throw new ConflictException("Can't reopen: some transfers are already paid");

        db.Transfers.RemoveRange(session.Transfers);
        foreach (var sp in session.SessionPlayer)
            sp.Adjustment = 0;
        session.Status = SessionStatus.Open;
        session.SettledAt = null;
        session.UpdatedAt = Clock.UtcNow;
        await SaveSessionChangesAsync();
        return SessionResponse.FromEntity(session);
    }

    // Only open games (no transfers yet): session players and buy-ins go with it via FK cascade.
    public async Task DeleteAsync(Guid sessionId)
    {
        var session = await db.Sessions.SingleOrDefaultAsync(s => s.Id == sessionId)
            ?? throw new NotFoundException($"Session {sessionId} not found");
        if (session.Status != SessionStatus.Open)
            throw new ConflictException("Only an open game can be deleted. Reopen it first.");

        db.Sessions.Remove(session);
        await SaveSessionChangesAsync();
    }

    // Every session mutation touches the sessions row (UpdatedAt), so the xmin token serializes them: a concurrent change makes this UPDATE affect 0 rows.
    private async Task SaveSessionChangesAsync()
    {
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateConcurrencyException) { throw new ConflictException("The session was changed by another request. Reload and try again."); }
    }

    private async Task<Session> LoadSessionAsync(Guid sessionId)
        => await db.Sessions
            .Include(s => s.SessionPlayer).ThenInclude(sp => sp.Player)
            .Include(s => s.SessionPlayer).ThenInclude(sp => sp.BuyIns.Where(b => b.VoidedAt == null))
            .Include(s => s.Transfers)
            .AsSplitQuery()
            .SingleOrDefaultAsync(s => s.Id == sessionId)
            ?? throw new NotFoundException($"Session {sessionId} not found");

    private static void EnsureOpen(Session session)
    {
        if (session.Status != SessionStatus.Open)
            throw new ConflictException("Session is not open");
    }

    private static void EnsureSettled(Session session)
    {
        if (session.Status != SessionStatus.Settled)
            throw new ConflictException("Session is not settled");
    }

    private static BuyIn NewBuyIn(SessionPlayer sessionPlayer, decimal amount, BuyInKind kind) => new()
    {
        Id = Guid.CreateVersion7(),
        SessionPlayerId = sessionPlayer.Id,
        Amount = amount,
        Kind = kind,
        CreatedAt = Clock.UtcNow
    };

    private static SessionPlayer NewSessionPlayer(Guid sessionId, Player player, decimal buyInAmount)
    {
        var sessionPlayer = new SessionPlayer { Id = Guid.CreateVersion7(), SessionId = sessionId, PlayerId = player.Id, Player = player };
        sessionPlayer.BuyIns.Add(NewBuyIn(sessionPlayer, buyInAmount, BuyInKind.Initial));
        return sessionPlayer;
    }
}
