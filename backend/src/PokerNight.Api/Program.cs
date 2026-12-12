using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using PokerNight.Api.Data;
using PokerNight.Api.Exceptions;
using PokerNight.Api.Services;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.

builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

// The container listens where the host routes traffic (Vercel: PORT, default 80); locally launchSettings decides.
if (Environment.GetEnvironmentVariable("PORT") is { Length: > 0 } port)
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

// Local/tests: ConnectionStrings:Default. Hosted: the Neon URL; the unpooled one is safe for migrations.
var databaseUrl = builder.Configuration["DATABASE_URL_UNPOOLED"] is { Length: > 0 } unpooled ? unpooled : builder.Configuration["DATABASE_URL"];
var connectionString = builder.Configuration.GetConnectionString("Default")
    ?? (string.IsNullOrEmpty(databaseUrl) ? null : DatabaseUrl.ToConnectionString(databaseUrl));

builder.Services.AddDbContext<PokerNightDbContext>(options =>
    options.UseNpgsql(connectionString)
           .UseSnakeCaseNamingConvention());

builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ProblemDetailsExceptionHandler>();

// shortcut: limits live in memory per instance (Vercel may run several / restart on scale-to-zero), so they are approximate;
// move to a shared store (e.g. Redis) if abuse becomes real.
// Partition key is RemoteIpAddress. ASPNETCORE_FORWARDEDHEADERS_ENABLED trusts X-Forwarded-For from ANY sender (no KnownProxies)
// and ForwardLimit defaults to 1, so the key is the LAST XFF entry (what the nearest proxy appended). If Vercel adds more than one
// hop, that entry may be a shared proxy IP and unrelated users would share a bucket; revisit ForwardLimit/KnownProxies then.
var rl = builder.Configuration.GetSection("RateLimiting");
var apiPerMinute = rl.GetValue("ApiPerMinute", 300);
var groupCreatesPerHour = rl.GetValue("GroupCreatesPerHour", 20);
builder.Services.AddRateLimiter(o =>
{
    // Only /api is limited: static files and the SPA fallback get NoLimiter.
    o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
        !ctx.Request.Path.StartsWithSegments("/api")
            ? RateLimitPartition.GetNoLimiter("static")
            : RateLimitPartition.GetFixedWindowLimiter(ClientIp(ctx),
                _ => new FixedWindowRateLimiterOptions { PermitLimit = apiPerMinute, Window = TimeSpan.FromMinutes(1) }));
    o.AddPolicy("group-create", ctx => RateLimitPartition.GetFixedWindowLimiter(ClientIp(ctx),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = groupCreatesPerHour, Window = TimeSpan.FromHours(1) }));
    o.OnRejected = async (ctx, ct) =>
    {
        var http = ctx.HttpContext;
        http.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        if (ctx.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
            http.Response.Headers.RetryAfter = ((int)Math.Ceiling(retryAfter.TotalSeconds)).ToString();
        // Ignore TryWriteAsync's bool, like the exception handler: the status is already set.
        await http.RequestServices.GetRequiredService<IProblemDetailsService>().TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = http,
            ProblemDetails = new ProblemDetails { Status = 429, Title = "Too Many Requests", Detail = "Too many requests. Try again later." }
        });
    };
});

static string ClientIp(HttpContext ctx) => ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";

builder.Services.AddScoped<GroupService>();
builder.Services.AddScoped<PlayerService>();
builder.Services.AddScoped<SessionService>();

builder.Services.AddOpenApi();


var app = builder.Build();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

if (app.Configuration.GetValue<bool>("MIGRATE_ON_STARTUP"))
{
    using var scope = app.Services.CreateScope();
    scope.ServiceProvider.GetRequiredService<PokerNightDbContext>().Database.Migrate();
}

app.UseExceptionHandler();

// HTTPS is terminated by the host's proxy (ASPNETCORE_FORWARDEDHEADERS_ENABLED in the image), so no redirect here.
// Vite assets are content-hashed; index.html must be revalidated so a deploy shows up on the next load.
var staticFiles = new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        if (ctx.File.Name.EndsWith(".html")) ctx.Context.Response.Headers.CacheControl = "no-cache";
    }
};
app.UseStaticFiles(staticFiles);

app.UseRateLimiter();

app.UseAuthorization();

app.MapControllers();

// The built frontend lives in wwwroot (only in the Docker image); unknown /api paths stay 404.
app.MapFallback("/api/{**rest}", () => Results.NotFound());
app.MapFallbackToFile("index.html", staticFiles);

app.Run();

public partial class Program;
