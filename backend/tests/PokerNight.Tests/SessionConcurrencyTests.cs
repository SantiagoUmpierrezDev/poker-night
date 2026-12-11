using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using PokerNight.Api.Contracts;
using PokerNight.Api.Data;

namespace PokerNight.Tests;

public class SessionConcurrencyTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task StaleSessionWrite_ThrowsDbUpdateConcurrencyException()
    {
        var http = factory.CreateClient();
        var g = await (await http.PostAsJsonAsync("/api/groups", new { name = "G" + Guid.NewGuid().ToString("N")[..12], defaultBuyIn = 100 })).Content.ReadFromJsonAsync<GroupResponse>() ?? throw new InvalidOperationException();
        var ids = new List<Guid>();
        for (var k = 0; k < 2; k++)
            ids.Add((await (await http.PostAsJsonAsync($"/api/groups/{g.Id}/players", new { displayName = "P" + Guid.NewGuid().ToString("N")[..12] })).Content.ReadFromJsonAsync<PlayerResponse>())!.Id);
        var res = await http.PostAsJsonAsync($"/api/groups/{g.Id}/sessions", new { playerIds = ids });
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var id = (await res.Content.ReadFromJsonAsync<SessionResponse>(new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web) { Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter() } }))!.Id;

        using var scope1 = factory.Services.CreateScope();
        using var scope2 = factory.Services.CreateScope();
        var db1 = scope1.ServiceProvider.GetRequiredService<PokerNightDbContext>();
        var db2 = scope2.ServiceProvider.GetRequiredService<PokerNightDbContext>();
        var s1 = await db1.Sessions.SingleAsync(s => s.Id == id);
        var s2 = await db2.Sessions.SingleAsync(s => s.Id == id);

        s1.UpdatedAt = DateTimeOffset.UtcNow;
        await db1.SaveChangesAsync();

        s2.UpdatedAt = DateTimeOffset.UtcNow.AddSeconds(1);
        await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => db2.SaveChangesAsync());
    }
}
