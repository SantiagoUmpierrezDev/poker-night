using Npgsql;
using PokerNight.Api.Data;

namespace PokerNight.Tests;

public class DatabaseUrlTests
{
    [Fact]
    public void ToConnectionString_NeonStyleUrl_MapsEveryPart()
    {
        var cs = new NpgsqlConnectionStringBuilder(DatabaseUrl.ToConnectionString(
            "postgresql://poker_owner:p%40ss%3Aword@ep-cool-1234.us-east-2.aws.neon.tech/pokernight?sslmode=require&channel_binding=require"));

        Assert.Equal("ep-cool-1234.us-east-2.aws.neon.tech", cs.Host);
        Assert.Equal(5432, cs.Port);
        Assert.Equal("poker_owner", cs.Username);
        Assert.Equal("p@ss:word", cs.Password);
        Assert.Equal("pokernight", cs.Database);
        Assert.Equal(SslMode.Require, cs.SslMode);
        Assert.Equal(ChannelBinding.Require, cs.ChannelBinding);
    }

    [Fact]
    public void ToConnectionString_ExplicitPortAndNoQuery_KeepsDefaults()
    {
        var cs = new NpgsqlConnectionStringBuilder(DatabaseUrl.ToConnectionString("postgres://poker:poker_dev@localhost:6543/db"));

        Assert.Equal(6543, cs.Port);
        Assert.Equal("db", cs.Database);
        Assert.Equal(SslMode.Prefer, cs.SslMode);
    }
}
