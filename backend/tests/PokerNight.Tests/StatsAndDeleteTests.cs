using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using PokerNight.Api.Contracts;

namespace PokerNight.Tests;

public class StatsAndDeleteTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly HttpClient _http = factory.CreateClient();

    private static string Unique() => Guid.NewGuid().ToString("N")[..12];

    private static async Task<T> Read<T>(HttpResponseMessage r, HttpStatusCode expected = HttpStatusCode.OK)
    {
        Assert.Equal(expected, r.StatusCode);
        return (await r.Content.ReadFromJsonAsync<T>(Json))!;
    }

    private async Task<GroupResponse> NewGroup()
        => await Read<GroupResponse>(await _http.PostAsJsonAsync("/api/groups", new { name = "G" + Unique(), defaultBuyIn = 100 }), HttpStatusCode.Created);

    private async Task<PlayerResponse> NewPlayer(Guid groupId, string name)
        => await Read<PlayerResponse>(await _http.PostAsJsonAsync($"/api/groups/{groupId}/players", new { displayName = name + Unique() }), HttpStatusCode.Created);

    private async Task<SessionResponse> NewSession(Guid groupId, PlayerResponse[] players, string? currency = null)
        => await Read<SessionResponse>(await _http.PostAsJsonAsync($"/api/groups/{groupId}/sessions", new { playerIds = players.Select(p => p.Id), currency }), HttpStatusCode.Created);

    private async Task Settle(Guid sid, PlayerResponse[] players, params decimal[] amounts)
    {
        await Read<SessionResponse>(await _http.PutAsJsonAsync($"/api/sessions/{sid}/cash-outs", new { cashOuts = players.Zip(amounts, (p, a) => new { playerId = p.Id, amount = a }) }));
        await Read<SessionResponse>(await _http.PostAsJsonAsync($"/api/sessions/{sid}/settle", new { acceptDiscrepancy = true }));
    }

    private Task<List<CurrencyStatsResponse>> Stats(Guid gid) => _http.GetAsync($"/api/groups/{gid}/stats").ContinueWith(t => Read<List<CurrencyStatsResponse>>(t.Result)).Unwrap();

    [Fact]
    public async Task Stats_CountsOnlySettledGames_AndRanksByNet()
    {
        var g = await NewGroup();
        var a = await NewPlayer(g.Id, "A");
        var b = await NewPlayer(g.Id, "B");
        PlayerResponse[] ps = [a, b];

        await Settle((await NewSession(g.Id, ps)).Id, ps, 150, 50); // a +50, b -50
        await Settle((await NewSession(g.Id, ps)).Id, ps, 70, 130); // a -30, b +30
        await NewSession(g.Id, ps); // open: ignored

        var stats = Assert.Single(await Stats(g.Id));
        Assert.Equal(("UYU", 2), (stats.Currency, stats.Games));
        var (first, second) = (stats.Players[0], stats.Players[1]);
        Assert.Equal((a.Id, 2, 20m, 1, 50m), (first.PlayerId, first.Games, first.Net, first.Wins, first.BiggestWin));
        Assert.Equal((b.Id, 2, -20m, 1, 30m), (second.PlayerId, second.Games, second.Net, second.Wins, second.BiggestWin));
    }

    [Fact]
    public async Task Stats_SplitsByCurrency_AndNullBiggestWinWhenNeverWon()
    {
        var g = await NewGroup();
        var a = await NewPlayer(g.Id, "A");
        var b = await NewPlayer(g.Id, "B");
        PlayerResponse[] ps = [a, b];

        await Settle((await NewSession(g.Id, ps, "USD")).Id, ps, 200, 0);
        await Settle((await NewSession(g.Id, ps)).Id, ps, 200, 0);

        var stats = await Stats(g.Id);
        Assert.Equal(["USD", "UYU"], stats.Select(s => s.Currency));
        Assert.All(stats, s => Assert.Equal(1, s.Games));
        Assert.Null(stats[0].Players.Single(p => p.PlayerId == b.Id).BiggestWin);
    }

    [Fact]
    public async Task Stats_EmptyGroup_IsEmpty_UnknownGroup_Is404()
    {
        Assert.Empty(await Stats((await NewGroup()).Id));
        Assert.Equal(HttpStatusCode.NotFound, (await _http.GetAsync($"/api/groups/{Guid.NewGuid()}/stats")).StatusCode);
    }

    [Fact]
    public async Task Delete_OpenGame_Is204_AndGone()
    {
        var g = await NewGroup();
        PlayerResponse[] ps = [await NewPlayer(g.Id, "A"), await NewPlayer(g.Id, "B")];
        var s = await NewSession(g.Id, ps);

        Assert.Equal(HttpStatusCode.NoContent, (await _http.DeleteAsync($"/api/sessions/{s.Id}")).StatusCode);

        Assert.Equal(HttpStatusCode.NotFound, (await _http.GetAsync($"/api/sessions/{s.Id}")).StatusCode);
        Assert.Empty(await Read<List<SessionSummaryResponse>>(await _http.GetAsync($"/api/groups/{g.Id}/sessions")));
    }

    [Fact]
    public async Task Delete_SettledGame_Is409_UnknownIs404_ReopenedIsDeletable()
    {
        var g = await NewGroup();
        PlayerResponse[] ps = [await NewPlayer(g.Id, "A"), await NewPlayer(g.Id, "B")];
        var s = await NewSession(g.Id, ps);
        await Settle(s.Id, ps, 150, 50);

        Assert.Equal(HttpStatusCode.Conflict, (await _http.DeleteAsync($"/api/sessions/{s.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _http.DeleteAsync($"/api/sessions/{Guid.NewGuid()}")).StatusCode);

        await Read<SessionResponse>(await _http.PostAsync($"/api/sessions/{s.Id}/reopen", null));
        Assert.Equal(HttpStatusCode.NoContent, (await _http.DeleteAsync($"/api/sessions/{s.Id}")).StatusCode);
    }
}
