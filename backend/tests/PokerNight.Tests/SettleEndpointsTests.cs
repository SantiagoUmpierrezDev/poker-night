using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using PokerNight.Api.Contracts;
using PokerNight.Api.Entities;

namespace PokerNight.Tests;

public class SettleEndpointsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly HttpClient _http = factory.CreateClient();

    private static string Unique() => Guid.NewGuid().ToString("N")[..12];

    private static async Task<T> Read<T>(HttpResponseMessage r, HttpStatusCode expected = HttpStatusCode.OK)
    {
        Assert.Equal(expected, r.StatusCode);
        return (await r.Content.ReadFromJsonAsync<T>(Json))!;
    }

    // 3 players, buy-in 100 each.
    private async Task<(SessionResponse s, Guid[] ids)> Setup()
    {
        var g = await Read<GroupResponse>(await _http.PostAsJsonAsync("/api/groups", new { name = "G" + Unique(), defaultBuyIn = 100 }), HttpStatusCode.Created);
        var ids = new List<Guid>();
        for (var i = 0; i < 3; i++)
            ids.Add((await Read<PlayerResponse>(await _http.PostAsJsonAsync($"/api/groups/{g.Id}/players", new { displayName = "P" + Unique() }), HttpStatusCode.Created)).Id);
        var s = await Read<SessionResponse>(await _http.PostAsJsonAsync($"/api/groups/{g.Id}/sessions", new { playerIds = ids }), HttpStatusCode.Created);
        return (s, [.. ids]);
    }

    private Task<HttpResponseMessage> CashOuts(Guid sid, Guid[] ids, params decimal[] amounts)
        => _http.PutAsJsonAsync($"/api/sessions/{sid}/cash-outs", new { cashOuts = ids.Zip(amounts, (p, a) => new { playerId = p, amount = a }) });

    private Task<HttpResponseMessage> Settle(Guid sid, bool accept = false) => _http.PostAsJsonAsync($"/api/sessions/{sid}/settle", new { acceptDiscrepancy = accept });
    private Task<HttpResponseMessage> Paid(Guid sid, Guid tid, bool paid) => _http.PutAsJsonAsync($"/api/sessions/{sid}/transfers/{tid}/paid", new { paid });
    private Task<HttpResponseMessage> Post(Guid sid, string action) => _http.PostAsync($"/api/sessions/{sid}/{action}", null);

    private async Task<(SessionResponse s, Guid[] ids)> Settled(params decimal[] amounts)
    {
        var (s, ids) = await Setup();
        await Read<SessionResponse>(await CashOuts(s.Id, ids, amounts));
        return (await Read<SessionResponse>(await Settle(s.Id, accept: true)), ids);
    }

    [Fact]
    public async Task HappyPath_NoDiscrepancy()
    {
        var (s, ids) = await Setup();
        var r = await Read<SessionResponse>(await CashOuts(s.Id, ids, 250, 50, 0));
        Assert.Equal(300m, r.TotalCashOut);
        Assert.Equal(0m, r.Difference);

        var settled = await Read<SessionResponse>(await Settle(s.Id));
        Assert.Equal(SessionStatus.Settled, settled.Status);
        Assert.NotNull(settled.SettledAt);
        Assert.Equal(0m, settled.Players.Sum(p => p.Net));
        Assert.All(settled.Players, p => Assert.Equal(0m, p.Adjustment));
        Assert.InRange(settled.Transfers.Count, 1, 2);
        Assert.All(settled.Transfers, t => Assert.True(t.Amount > 0));
        foreach (var p in settled.Players.Where(p => p.Net < 0))
            Assert.Equal(-p.Net, settled.Transfers.Where(t => t.FromPlayerId == p.PlayerId).Sum(t => t.Amount));
        foreach (var p in settled.Players.Where(p => p.Net > 0))
            Assert.Equal(p.Net, settled.Transfers.Where(t => t.ToPlayerId == p.PlayerId).Sum(t => t.Amount));

        var got = await Read<SessionResponse>(await _http.GetAsync($"/api/sessions/{s.Id}"));
        Assert.Equivalent(settled, got, strict: true);
    }

    [Fact]
    public async Task PartialCashOuts_ThenSettle_ListsMissing()
    {
        var (s, ids) = await Setup();
        var r = await Read<SessionResponse>(await CashOuts(s.Id, ids[..1], 120));
        Assert.Equal(120m, r.TotalCashOut);
        Assert.Null(r.Difference);

        var res = await Settle(s.Id);
        Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
        var body = await res.Content.ReadAsStringAsync();
        foreach (var p in r.Players.Where(p => p.PlayerId != ids[0]))
            Assert.Contains(p.DisplayName, body);
        Assert.DoesNotContain(r.Players.Single(p => p.PlayerId == ids[0]).DisplayName, body);
    }

    [Fact]
    public async Task Discrepancy_Rejected_UnlessAccepted_AndSplitExactly()
    {
        var (s, ids) = await Setup();
        var r = await Read<SessionResponse>(await CashOuts(s.Id, ids, 240, 50, 0));
        Assert.Equal(-10m, r.Difference);
        Assert.Equal(HttpStatusCode.Conflict, (await Settle(s.Id)).StatusCode);

        var settled = await Read<SessionResponse>(await Settle(s.Id, accept: true));
        Assert.Equal(SessionStatus.Settled, settled.Status);
        Assert.Equal(10m, settled.Players.Sum(p => p.Adjustment));
        Assert.Equal(0m, settled.Players.Sum(p => p.Net));
        Assert.Equal(3.33m, settled.Players.Single(p => p.PlayerId == ids[0]).Adjustment); // winner absorbs rounding
        Assert.Equal(3.34m, settled.Players.Single(p => p.PlayerId == ids[2]).Adjustment);
    }

    [Fact]
    public async Task AfterSettle_CashOutsRefillsAndSettleAreConflicts()
    {
        var (s, ids) = await Settled(250, 50, 0);
        Assert.Equal(HttpStatusCode.Conflict, (await CashOuts(s.Id, ids, 1, 1, 1)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Post(s.Id, $"players/{ids[0]}/refills")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Settle(s.Id)).StatusCode);
    }

    [Fact]
    public async Task MarkPaid_Unpaid_Unknown_AndOpenSession()
    {
        var (open, _) = await Setup();
        Assert.Equal(HttpStatusCode.Conflict, (await Paid(open.Id, Guid.NewGuid(), true)).StatusCode);

        var (s, _) = await Settled(250, 50, 0);
        var t = s.Transfers[0];
        var paid = await Read<SessionResponse>(await Paid(s.Id, t.Id, true));
        var paidAt = paid.Transfers.Single(x => x.Id == t.Id).PaidAt;
        Assert.NotNull(paidAt);
        var again = await Read<SessionResponse>(await Paid(s.Id, t.Id, true));
        Assert.Equal(paidAt, again.Transfers.Single(x => x.Id == t.Id).PaidAt);
        var unpaid = await Read<SessionResponse>(await Paid(s.Id, t.Id, false));
        Assert.Null(unpaid.Transfers.Single(x => x.Id == t.Id).PaidAt);

        Assert.Equal(HttpStatusCode.NotFound, (await Paid(s.Id, Guid.NewGuid(), true)).StatusCode);
    }

    [Fact]
    public async Task Reopen_WithoutPaid_RestoresOpen_KeepsCashOuts()
    {
        var (s, ids) = await Settled(240, 50, 0);
        var r = await Read<SessionResponse>(await Post(s.Id, "reopen"));
        Assert.Equal(SessionStatus.Open, r.Status);
        Assert.Null(r.SettledAt);
        Assert.Empty(r.Transfers);
        Assert.All(r.Players, p => Assert.Equal(0m, p.Adjustment));
        Assert.Equal([240m, 50m, 0m], ids.Select(id => r.Players.Single(p => p.PlayerId == id).CashOutAmount!.Value));

        var again = await Read<SessionResponse>(await Settle(s.Id, accept: true)); // can settle again
        Assert.NotEmpty(again.Transfers);
    }

    [Fact]
    public async Task Reopen_WithPaidTransfer_Is409()
    {
        var (s, _) = await Settled(250, 50, 0);
        await Read<SessionResponse>(await Paid(s.Id, s.Transfers[0].Id, true));
        Assert.Equal(HttpStatusCode.Conflict, (await Post(s.Id, "reopen")).StatusCode);
    }

    [Fact]
    public async Task Close_SetsClosedAt_ThenConflicts_AndStillAllowsPaid()
    {
        var (s, _) = await Settled(250, 50, 0);
        var c = await Read<SessionResponse>(await Post(s.Id, "close"));
        Assert.Equal(SessionStatus.Closed, c.Status);
        Assert.NotNull(c.ClosedAt);
        Assert.Equal(HttpStatusCode.Conflict, (await Post(s.Id, "close")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Post(s.Id, "reopen")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Paid(s.Id, s.Transfers[0].Id, true)).StatusCode);

        var (open, _) = await Setup();
        Assert.Equal(HttpStatusCode.Conflict, (await Post(open.Id, "close")).StatusCode);
    }

    [Fact]
    public async Task CashOutValidation_Is400()
    {
        var (s, ids) = await Setup();
        Assert.Equal(HttpStatusCode.BadRequest, (await CashOuts(s.Id, ids[..1], -1)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await CashOuts(s.Id, ids[..1], 10.555m)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await CashOuts(s.Id, [ids[0], ids[0]], 1, 2)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await CashOuts(s.Id, [Guid.NewGuid()], 1)).StatusCode);
    }

    [Fact]
    public async Task ConcurrentSettle_NeverDuplicatesTransfers()
    {
        var expected = (await Settled(250, 50, 0)).s.Transfers.Count;
        for (var n = 0; n < 5; n++)
        {
            var (s, ids) = await Setup();
            await Read<SessionResponse>(await CashOuts(s.Id, ids, 250, 50, 0));

            var codes = (await Task.WhenAll(Settle(s.Id), Settle(s.Id))).Select(r => r.StatusCode).ToList();

            Assert.DoesNotContain(HttpStatusCode.InternalServerError, codes);
            Assert.Single(codes, HttpStatusCode.OK);
            var got = await Read<SessionResponse>(await _http.GetAsync($"/api/sessions/{s.Id}"));
            Assert.Equal(SessionStatus.Settled, got.Status);
            Assert.Equal(expected, got.Transfers.Count);
        }
    }

    [Fact]
    public async Task ConcurrentClose_OneWins_Never500()
    {
        for (var n = 0; n < 5; n++)
        {
            var (s, _) = await Settled(250, 50, 0);
            var codes = (await Task.WhenAll(Post(s.Id, "close"), Post(s.Id, "close"))).Select(r => r.StatusCode).OrderBy(c => c).ToList();
            Assert.Equal([HttpStatusCode.OK, HttpStatusCode.Conflict], codes);
        }
    }
}
