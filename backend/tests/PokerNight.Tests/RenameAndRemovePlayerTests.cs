using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using PokerNight.Api.Contracts;

namespace PokerNight.Tests;

public class RenameAndRemovePlayerTests(ApiFactory factory) : IClassFixture<ApiFactory>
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

    private async Task<PlayerResponse> NewPlayer(Guid groupId)
        => await Read<PlayerResponse>(await _http.PostAsJsonAsync($"/api/groups/{groupId}/players", new { displayName = "P" + Unique() }), HttpStatusCode.Created);

    private async Task<(GroupResponse g, PlayerResponse[] ps, SessionResponse s)> Game(int players)
    {
        var g = await NewGroup();
        var ps = new List<PlayerResponse>();
        for (var i = 0; i < players; i++) ps.Add(await NewPlayer(g.Id));
        var s = await Read<SessionResponse>(await _http.PostAsJsonAsync($"/api/groups/{g.Id}/sessions", new { playerIds = ps.Take(2).Select(p => p.Id) }), HttpStatusCode.Created);
        return (g, [.. ps], s);
    }

    private Task<HttpResponseMessage> Late(Guid sid, Guid pid) => _http.PostAsJsonAsync($"/api/sessions/{sid}/players", new { playerId = pid });
    private Task<HttpResponseMessage> Remove(Guid sid, Guid pid) => _http.DeleteAsync($"/api/sessions/{sid}/players/{pid}");

    [Fact]
    public async Task Rename_TrimsAndPersists()
    {
        var g = await NewGroup();

        var renamed = await Read<GroupResponse>(await _http.PatchAsJsonAsync($"/api/groups/{g.Id}", new { name = "  Los jueves  " }));

        Assert.Equal("Los jueves", renamed.Name);
        Assert.Equal(g.DefaultBuyIn, renamed.DefaultBuyIn);
        Assert.Equal("Los jueves", (await Read<GroupResponse>(await _http.GetAsync($"/api/groups/{g.Id}"))).Name);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Rename_BlankName_Is400(string name)
    {
        var g = await NewGroup();
        Assert.Equal(HttpStatusCode.BadRequest, (await _http.PatchAsJsonAsync($"/api/groups/{g.Id}", new { name })).StatusCode);
    }

    [Fact]
    public async Task Rename_TooLongName_Is400()
    {
        var g = await NewGroup();
        Assert.Equal(HttpStatusCode.BadRequest, (await _http.PatchAsJsonAsync($"/api/groups/{g.Id}", new { name = new string('x', 51) })).StatusCode);
    }

    [Fact]
    public async Task Rename_UnknownGroup_Is404()
        => Assert.Equal(HttpStatusCode.NotFound, (await _http.PatchAsJsonAsync($"/api/groups/{Guid.NewGuid()}", new { name = "X" })).StatusCode);

    [Fact]
    public async Task RemovePlayer_LateJoin_RemovesThemAndTheirBuyIn()
    {
        var (_, ps, s) = await Game(3);
        var withLate = await Read<SessionResponse>(await Late(s.Id, ps[2].Id));
        Assert.Equal(300m, withLate.TotalInBank);

        var after = await Read<SessionResponse>(await Remove(s.Id, ps[2].Id));

        Assert.Equal(200m, after.TotalInBank);
        Assert.DoesNotContain(after.Players, p => p.PlayerId == ps[2].Id);
        Assert.Equivalent(after, await Read<SessionResponse>(await _http.GetAsync($"/api/sessions/{s.Id}")), strict: true);
        // They can be added again.
        Assert.Equal(HttpStatusCode.OK, (await Late(s.Id, ps[2].Id)).StatusCode);
    }

    [Fact]
    public async Task RemovePlayer_WithVoidedRefill_IsAllowed()
    {
        var (_, ps, s) = await Game(3);
        await Read<SessionResponse>(await Late(s.Id, ps[2].Id));
        var refilled = await Read<SessionResponse>(await _http.PostAsync($"/api/sessions/{s.Id}/players/{ps[2].Id}/refills", null));
        var refill = refilled.Players.Single(p => p.PlayerId == ps[2].Id).BuyIns.Single(b => b.Kind == Api.Entities.BuyInKind.Refill);
        await Read<SessionResponse>(await _http.PostAsync($"/api/sessions/{s.Id}/buy-ins/{refill.Id}/void", null));

        var after = await Read<SessionResponse>(await Remove(s.Id, ps[2].Id));

        Assert.Equal(200m, after.TotalInBank);
    }

    [Fact]
    public async Task RemovePlayer_WithRefill_Is409()
    {
        var (_, ps, s) = await Game(3);
        await Read<SessionResponse>(await Late(s.Id, ps[2].Id));
        await Read<SessionResponse>(await _http.PostAsync($"/api/sessions/{s.Id}/players/{ps[2].Id}/refills", null));

        Assert.Equal(HttpStatusCode.Conflict, (await Remove(s.Id, ps[2].Id)).StatusCode);
    }

    [Fact]
    public async Task RemovePlayer_WithCashOut_Is409()
    {
        var (_, ps, s) = await Game(3);
        await Read<SessionResponse>(await Late(s.Id, ps[2].Id));
        await Read<SessionResponse>(await _http.PutAsJsonAsync($"/api/sessions/{s.Id}/cash-outs", new { cashOuts = new[] { new { playerId = ps[2].Id, amount = 50 } } }));

        Assert.Equal(HttpStatusCode.Conflict, (await Remove(s.Id, ps[2].Id)).StatusCode);
    }

    [Fact]
    public async Task RemovePlayer_WhenOnlyTwoRemain_Is409()
    {
        var (_, ps, s) = await Game(2);
        Assert.Equal(HttpStatusCode.Conflict, (await Remove(s.Id, ps[0].Id)).StatusCode);
    }

    [Fact]
    public async Task RemovePlayer_SettledGame_Is409()
    {
        var (_, ps, s) = await Game(3);
        await Read<SessionResponse>(await Late(s.Id, ps[2].Id));
        await Read<SessionResponse>(await _http.PutAsJsonAsync($"/api/sessions/{s.Id}/cash-outs", new { cashOuts = ps.Select(p => new { playerId = p.Id, amount = 100 }) }));
        await Read<SessionResponse>(await _http.PostAsJsonAsync($"/api/sessions/{s.Id}/settle", new { }));

        Assert.Equal(HttpStatusCode.Conflict, (await Remove(s.Id, ps[2].Id)).StatusCode);
    }

    [Fact]
    public async Task RemovePlayer_Unknown_Is404()
    {
        var (_, ps, s) = await Game(3);
        Assert.Equal(HttpStatusCode.NotFound, (await Remove(s.Id, ps[2].Id)).StatusCode); // exists in group, not in game
        Assert.Equal(HttpStatusCode.NotFound, (await Remove(Guid.NewGuid(), ps[0].Id)).StatusCode);
    }
}
