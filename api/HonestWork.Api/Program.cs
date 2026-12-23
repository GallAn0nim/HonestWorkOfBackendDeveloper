using System.Text.Json.Serialization;
using HonestWork.Api.Data;
using HonestWork.Api.Features.Auth;
using HonestWork.Api.Features.Cache;
using HonestWork.Api.Features.Cv;
using HonestWork.Api.Features.Mazes;
using HonestWork.Api.Features.Observability;
using HonestWork.Api.Features.Quotes;
using HonestWork.Api.Features.Race;
using HonestWork.Api.Features.Sorting;
using HonestWork.Api.Shared;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);
builder.Services.Configure<KestrelServerOptions>(builder.Configuration.GetSection("Kestrel"));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddControllers()
    .AddJsonOptions(options => options.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull);
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();
builder.Services.AddApiRateLimiting();
builder.Services.AddTrustedProxies(builder.Configuration);
builder.Services.AddDatabase(builder.Configuration);
builder.Services.AddAuth(builder.Environment);
builder.Services.AddSorting();
builder.Services.AddMazes();
builder.Services.AddCache();
builder.Services.AddRace();
builder.Services.AddQuotes();
builder.Services.AddCv();
builder.AddObservability();

if (!builder.Environment.IsDevelopment())
{
    builder.Logging.AddJsonConsole(options =>
    {
        options.IncludeScopes = true;
        options.UseUtcTimestamp = true;
    });
}

var app = builder.Build();
await app.Services.GetRequiredService<IAsyncStartupValidator>().ValidateAsync(CancellationToken.None);
app.StartObservability();
app.Services.MigrateDatabase();
app.UseForwardedHeaders();
app.UseExceptionHandler();
// Before the HTTPS redirect and the rate limits, which the container's own health check must not meet.
app.UseHealthChecks("/health");
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseSwaggerUI(options => options.SwaggerEndpoint("/openapi/v1.json", "HonestWork API"));
}
else
{
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
await app.RunAsync();

public partial class Program;
