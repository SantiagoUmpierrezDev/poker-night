using Microsoft.EntityFrameworkCore;
using PokerNight.Api.Entities;

namespace PokerNight.Api.Data;

public class PokerNightDbContext(DbContextOptions<PokerNightDbContext> options)
    : DbContext(options)
{
    public DbSet<Group> Groups => Set<Group>();
    public DbSet<BuyIn> BuyIns => Set<BuyIn>();
    public DbSet<Player> Players => Set<Player>();
    public DbSet<Session> Sessions => Set<Session>();
    public DbSet<SessionPlayer> SessionPlayers => Set<SessionPlayer>();
    public DbSet<Transfer> Transfers => Set<Transfer>();
    
    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        
        modelBuilder.Entity<Transfer>(entity =>
        {
                entity.HasOne(transfer => transfer.FromSessionPlayer)
                .WithMany()
                .HasForeignKey(transfer => transfer.FromSessionPlayerId)
                .OnDelete(DeleteBehavior.Restrict);

                entity.HasOne(transfer => transfer.ToSessionPlayer)
                .WithMany()
                .HasForeignKey(transfer => transfer.ToSessionPlayerId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<SessionPlayer>()
            .HasIndex(sessionPlayer => new {sessionPlayer.SessionId, sessionPlayer.PlayerId})
            .IsUnique();

        modelBuilder.HasPostgresExtension("citext").Entity<Player>()
            .Property(player => player.DisplayName)
            .HasColumnType("citext");

        modelBuilder.Entity<Player>()
            .HasIndex(player => new {player.DisplayName, player.GroupId})
            .IsUnique();

        modelBuilder.Entity<Session>()
            .Property(session => session.Status)
            .HasConversion<string>();

        modelBuilder.Entity<BuyIn>()
            .Property(buyIn => buyIn.Kind)
            .HasConversion<string>();
    }
}