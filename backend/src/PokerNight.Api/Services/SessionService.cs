using Microsoft.EntityFrameworkCore;
using Npgsql;
using PokerNight.Api.Contracts;
using PokerNight.Api.Data;
using PokerNight.Api.Entities;
using PokerNight.Api.Exceptions;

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
            StartedAt = now
        };

        foreach (var player in players)
            session.SessionPlayer.Add(NewSessionPlayer(session.Id, player, session.BuyInAmount));

        db.Sessions.Add(session);
        await db.SaveChangesAsync();

        return SessionResponse.FromEntity(session);
    }

    public async Task<SessionResponse> GetSessionAsync(Guid id)
        => SessionResponse.FromEntity(await LoadSessionAsync(id));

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
        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            throw new ConflictException("Player already in session");
        }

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
        await db.SaveChangesAsync();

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
        buyIn.VoidedAt ??= Clock.UtcNow;

        await db.SaveChangesAsync();

        return SessionResponse.FromEntity(await LoadSessionAsync(sessionId));
    }

    private async Task<Session> LoadSessionAsync(Guid sessionId)
        => await db.Sessions
            .Include(s => s.SessionPlayer).ThenInclude(sp => sp.Player)
            .Include(s => s.SessionPlayer).ThenInclude(sp => sp.BuyIns.Where(b => b.VoidedAt == null))
            .AsSplitQuery()
            .SingleOrDefaultAsync(s => s.Id == sessionId)
            ?? throw new NotFoundException($"Session {sessionId} not found");

    private static void EnsureOpen(Session session)
    {
        if (session.Status != SessionStatus.Open)
            throw new ConflictException("Session is not open");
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
