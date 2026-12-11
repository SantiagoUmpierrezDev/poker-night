namespace PokerNight.Api.Services;

// Postgres timestamptz has microsecond precision; truncate so in-memory values equal what is stored.
public static class Clock
{
    public static DateTimeOffset UtcNow { get { var t = DateTimeOffset.UtcNow; return t.AddTicks(-(t.Ticks % 10)); } }
}
