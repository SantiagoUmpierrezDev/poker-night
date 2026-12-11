using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using PokerNight.Api.Contracts;
using PokerNight.Api.Entities;

namespace PokerNight.Tests;

public class SessionEndpointsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly HttpClient _http = factory.CreateClient();

    private static string Unique() => Guid.NewGuid().ToString("N")[..12];

    private async Task<T> Read<T>(HttpResponseMessage r, HttpStatusCode expected = HttpStatusCode.OK)
    {
        Assert.Equal(expected, r.StatusCode);
        return (await r.Content.ReadFromJsonAsync<T>(Json))!;
    }

    private async Task<GroupResponse> CreateGroup(decimal buyIn = 100, int? maxRefills = 2)
        => await Read<GroupResponse>(await _http.PostAsJsonAsync("/api/groups", new { name = "G" + Unique(), defaultBuyIn = buyIn, defaultMaxRefills = maxRefills }), HttpStatusCode.Created);

    private async Task<PlayerResponse> CreatePlayer(Guid groupId)
        => await Read<PlayerResponse>(await _http.PostAsJsonAsync($"/api/groups/{groupId}/players", new { displayName = "P" + Unique() }), HttpStatusCode.Created);

    private Task<HttpResponseMessage> Start(Guid groupId, object body) => _http.PostAsJsonAsync($"/api/groups/{groupId}/sessions", body);

    private async Task<(GroupResponse g, PlayerResponse a, PlayerResponse b, SessionResponse s)> Setup(int? maxRefills = 2)
    {
        var g = await CreateGroup(maxRefills: maxRefills);
        var a = await CreatePlayer(g.Id);
        var b = await CreatePlayer(g.Id);
        var s = await Read<SessionResponse>(await Start(g.Id, new { playerIds = new[] { a.Id, b.Id } }), HttpStatusCode.Created);
        return (g, a, b, s);
    }

    [Fact]
    public async Task Start_UsesGroupDefaults_AndEqualsGet()
    {
        var (g, _, _, s) = await Setup();

        Assert.Equal("UYU", s.Currency);
        Assert.Equal(2, s.MaxRefills);
        Assert.Equal("Partida", s.Name);
        Assert.Equal(100m, s.BuyInAmount);
        Assert.All(s.Players, p => Assert.Equal(BuyInKind.Initial, Assert.Single(p.BuyIns).Kind));
        Assert.Equal(2, s.Players.Count);
        Assert.Equal(200m, s.TotalInBank);

        var got = await Read<SessionResponse>(await _http.GetAsync($"/api/sessions/{s.Id}"));
        Assert.Equivalent(s, got, strict: true);
        Assert.Equal(s.StartedAt, got.StartedAt);
        Assert.Equal(s.Players.SelectMany(p => p.BuyIns).Select(b => b.CreatedAt), got.Players.SelectMany(p => p.BuyIns).Select(b => b.CreatedAt));
    }

    [Fact]
    public async Task GroupSessions_AreListedNewestFirst_WithBankAndPlayerCount()
    {
        var (g, a, b, first) = await Setup();
        var second = await Read<SessionResponse>(await Start(g.Id, new { playerIds = new[] { a.Id, b.Id } }), HttpStatusCode.Created);
        await Read<SessionResponse>(await _http.PostAsync($"/api/sessions/{first.Id}/players/{a.Id}/refills", null));
        var withRefills = await Read<SessionResponse>(await _http.PostAsync($"/api/sessions/{first.Id}/players/{b.Id}/refills", null));
        var refill = withRefills.Players.Single(p => p.PlayerId == b.Id).BuyIns.Single(x => x.Kind == BuyInKind.Refill);
        await Read<SessionResponse>(await _http.PostAsync($"/api/sessions/{first.Id}/buy-ins/{refill.Id}/void", null));

        var list = await Read<List<SessionSummaryResponse>>(await _http.GetAsync($"/api/groups/{g.Id}/sessions"));

        Assert.Equal([second.Id, first.Id], list.Select(x => x.Id));
        Assert.Equal((200m, 2), (list[0].TotalInBank, list[0].PlayerCount));
        Assert.Equal((300m, 2), (list[1].TotalInBank, list[1].PlayerCount));
    }

    [Fact]
    public async Task GroupSessions_UnknownGroup_Is404()
        => Assert.Equal(HttpStatusCode.NotFound, (await _http.GetAsync($"/api/groups/{Guid.NewGuid()}/sessions")).StatusCode);

    [Fact]
    public async Task UnlimitedRefills_OverridesGroupDefault()
    {
        var g = await CreateGroup(maxRefills: 5);
        var a = await CreatePlayer(g.Id);
        var b = await CreatePlayer(g.Id);
        var s = await Read<SessionResponse>(await Start(g.Id, new { playerIds = new[] { a.Id, b.Id }, unlimitedRefills = true }), HttpStatusCode.Created);
        Assert.Null(s.MaxRefills);

        var bad = await Start(g.Id, new { playerIds = new[] { a.Id, b.Id }, unlimitedRefills = true, maxRefills = 3 });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
    }

    [Fact]
    public async Task Start_DuplicatePlayerIds_Is400()
    {
        var g = await CreateGroup();
        var a = await CreatePlayer(g.Id);
        Assert.Equal(HttpStatusCode.BadRequest, (await Start(g.Id, new { playerIds = new[] { a.Id, a.Id } })).StatusCode);
    }

    [Fact]
    public async Task MoreThanTwoDecimals_Is400()
    {
        var g = await CreateGroup();
        var a = await CreatePlayer(g.Id);
        var b = await CreatePlayer(g.Id);
        Assert.Equal(HttpStatusCode.BadRequest, (await Start(g.Id, new { playerIds = new[] { a.Id, b.Id }, buyInAmount = 100.555m })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _http.PostAsJsonAsync("/api/groups", new { name = "G" + Unique(), defaultBuyIn = 100.555m })).StatusCode);
    }

    [Fact]
    public async Task Refill_AddsBuyIn_AndAllowsExceedingMax()
    {
        var (_, a, _, s) = await Setup(maxRefills: 1);
        SessionResponse r = s;
        for (var i = 0; i < 2; i++)
            r = await Read<SessionResponse>(await _http.PostAsync($"/api/sessions/{s.Id}/players/{a.Id}/refills", null));

        var p = r.Players.Single(x => x.PlayerId == a.Id);
        Assert.Equal(2, p.RefillCount);
        Assert.True(p.RefillCount > r.MaxRefills);
        Assert.Equal(300m, p.TotalBuyIn);
        Assert.Equal(BuyInKind.Refill, p.BuyIns.Last().Kind);
    }

    [Fact]
    public async Task LateJoin_AddsPlayer_ThenConflict_ThenBadRequest()
    {
        var (g, _, _, s) = await Setup();
        var c = await CreatePlayer(g.Id);

        var r = await Read<SessionResponse>(await _http.PostAsJsonAsync($"/api/sessions/{s.Id}/players", new { playerId = c.Id }));
        Assert.Equal(BuyInKind.Initial, Assert.Single(r.Players.Single(p => p.PlayerId == c.Id).BuyIns).Kind);
        Assert.Equal(300m, r.TotalInBank);

        Assert.Equal(HttpStatusCode.Conflict, (await _http.PostAsJsonAsync($"/api/sessions/{s.Id}/players", new { playerId = c.Id })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _http.PostAsJsonAsync($"/api/sessions/{s.Id}/players", new { })).StatusCode);
    }

    [Fact]
    public async Task VoidRefill_IsIdempotent_AndInitialCantBeVoided()
    {
        var (_, a, _, s) = await Setup();
        var withRefill = await Read<SessionResponse>(await _http.PostAsync($"/api/sessions/{s.Id}/players/{a.Id}/refills", null));
        var player = withRefill.Players.Single(p => p.PlayerId == a.Id);
        var refill = player.BuyIns.Single(b => b.Kind == BuyInKind.Refill);

        var voided = await Read<SessionResponse>(await _http.PostAsync($"/api/sessions/{s.Id}/buy-ins/{refill.Id}/void", null));
        Assert.Equal(0, voided.Players.Single(p => p.PlayerId == a.Id).RefillCount);
        Assert.Equal(200m, voided.TotalInBank);

        var again = await Read<SessionResponse>(await _http.PostAsync($"/api/sessions/{s.Id}/buy-ins/{refill.Id}/void", null));
        Assert.Equivalent(voided, again, strict: true);

        var initial = s.Players.First().BuyIns.Single();
        Assert.Equal(HttpStatusCode.Conflict, (await _http.PostAsync($"/api/sessions/{s.Id}/buy-ins/{initial.Id}/void", null)).StatusCode);
    }

    [Fact]
    public async Task ConcurrentLateJoin_OneWins_OtherConflicts()
    {
        for (var i = 0; i < 5; i++)
        {
            var (g, _, _, s) = await Setup();
            var c = await CreatePlayer(g.Id);
            var codes = (await Task.WhenAll(Enumerable.Range(0, 2)
                .Select(_ => _http.PostAsJsonAsync($"/api/sessions/{s.Id}/players", new { playerId = c.Id }))))
                .Select(r => r.StatusCode).OrderBy(c => c).ToArray();
            Assert.Equal([HttpStatusCode.OK, HttpStatusCode.Conflict], codes);
        }
    }

    [Fact]
    public async Task UnknownSession_Is404()
        => Assert.Equal(HttpStatusCode.NotFound, (await _http.GetAsync($"/api/sessions/{Guid.NewGuid()}")).StatusCode);
}
