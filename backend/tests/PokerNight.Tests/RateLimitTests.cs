using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;

namespace PokerNight.Tests;

public class RateLimitTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    // Own limits per test (fresh in-memory limiter per factory), so the order of tests doesn't matter.
    private HttpClient Client(int apiPerMinute, int groupCreatesPerHour) => factory.WithWebHostBuilder(b =>
    {
        b.UseSetting("RateLimiting:ApiPerMinute", apiPerMinute.ToString());
        b.UseSetting("RateLimiting:GroupCreatesPerHour", groupCreatesPerHour.ToString());
    }).CreateClient();

    private static Task<HttpResponseMessage> CreateGroup(HttpClient http)
        => http.PostAsJsonAsync("/api/groups", new { name = "G" + Guid.NewGuid().ToString("N")[..12], defaultBuyIn = 100, defaultMaxRefills = 2 });

    [Fact]
    public async Task Api_requests_over_the_limit_get_429_problem_details_with_retry_after()
    {
        var http = Client(apiPerMinute: 3, groupCreatesPerHour: 100);
        for (var i = 0; i < 3; i++)
            Assert.Equal(HttpStatusCode.NotFound, (await http.GetAsync($"/api/groups/{Guid.NewGuid()}")).StatusCode);

        var res = await http.GetAsync($"/api/groups/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.TooManyRequests, res.StatusCode);
        Assert.Equal("application/problem+json", res.Content.Headers.ContentType?.MediaType);
        Assert.Equal(429, (await res.Content.ReadFromJsonAsync<ProblemDetails>())!.Status);
        Assert.True(res.Headers.RetryAfter?.Delta > TimeSpan.Zero);
    }

    [Fact]
    public async Task Group_creation_has_its_own_stricter_limit()
    {
        var http = Client(apiPerMinute: 100, groupCreatesPerHour: 2);
        Assert.Equal(HttpStatusCode.Created, (await CreateGroup(http)).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await CreateGroup(http)).StatusCode);

        Assert.Equal(HttpStatusCode.TooManyRequests, (await CreateGroup(http)).StatusCode);
        // Other API calls are still under the global limit.
        Assert.Equal(HttpStatusCode.NotFound, (await http.GetAsync($"/api/groups/{Guid.NewGuid()}")).StatusCode);
    }

    [Fact]
    public async Task Non_api_paths_are_never_limited()
    {
        var http = Client(apiPerMinute: 1, groupCreatesPerHour: 1);
        for (var i = 0; i < 5; i++)
            Assert.NotEqual(HttpStatusCode.TooManyRequests, (await http.GetAsync("/index.html")).StatusCode);
    }
}
