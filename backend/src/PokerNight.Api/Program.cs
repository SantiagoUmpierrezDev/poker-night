using System.Text.Json.Serialization;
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

app.UseAuthorization();

app.MapControllers();

// The built frontend lives in wwwroot (only in the Docker image); unknown /api paths stay 404.
app.MapFallback("/api/{**rest}", () => Results.NotFound());
app.MapFallbackToFile("index.html", staticFiles);

app.Run();

public partial class Program;
