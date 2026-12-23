using System.Net;
using System.Net.Http.Json;
using HonestWork.Api.Features.Cache;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace HonestWork.Api.Tests;

public class CacheServiceTests(SignedInFactory factory) : IClassFixture<SignedInFactory>
{
    [Fact]
    public async Task Settings_tell_the_configured_limits()
    {
        var client = factory.WithWebHostBuilder(builder => builder
            .UseSetting("Cache:ActivateAtRps", "6")
            .UseSetting("Cache:EntrySeconds", "45")
            .UseSetting("Cache:MaxConcurrentQueries", "3")
            .UseSetting("Cache:SessionIdleSeconds", "90")).CreateClient();

        var settings = await client.GetFromJsonAsync<CacheSettings>("/api/cache/settings");

        Assert.Equal(new CacheSettings(ActivateAtRps: 6, EntrySeconds: 45, MaxConcurrentQueries: 3, SessionIdleSeconds: 90), settings);
    }

    [Fact]
    public async Task Slow_traffic_always_reads_the_database()
    {
        var client = factory.CreateClient();
        var sessionId = Guid.NewGuid();

        var first = await Query(client, sessionId);
        var second = await Query(client, sessionId);

        Assert.All([first, second], response =>
        {
            Assert.Equal(CacheStatus.Disabled, response.CacheStatus);
            Assert.Equal(ReportSource.PostgreSql, response.Source);
        });
        Assert.NotEmpty(second.Rows);
    }

    [Fact]
    public async Task Busy_traffic_queries_once_then_serves_the_cached_rows()
    {
        var client = WithSetting("Cache:ActivateAtRps", "1");
        var sessionId = Guid.NewGuid();

        var miss = await Query(client, sessionId);
        var hit = await Query(client, sessionId);

        Assert.Equal(CacheStatus.Miss, miss.CacheStatus);
        Assert.Equal(ReportSource.PostgreSql, miss.Source);
        Assert.Equal(CacheStatus.Hit, hit.CacheStatus);
        Assert.Equal(ReportSource.Cache, hit.Source);
        Assert.Equal(1, hit.Metrics.Queries);
        Assert.Equal(miss.Rows, hit.Rows);
    }

    [Fact]
    public async Task Sessions_do_not_share_cached_rows()
    {
        var client = WithSetting("Cache:ActivateAtRps", "1");
        await Query(client, Guid.NewGuid());

        var other = await Query(client, Guid.NewGuid());

        Assert.Equal(CacheStatus.Miss, other.CacheStatus);
    }

    [Fact]
    public async Task Reset_drops_the_cached_rows_and_the_counters()
    {
        var client = WithSetting("Cache:ActivateAtRps", "1");
        var sessionId = Guid.NewGuid();
        await Query(client, sessionId);

        await client.PostAsync($"/api/cache/{sessionId}/reset", null);
        var afterReset = await Query(client, sessionId);

        Assert.Equal(CacheStatus.Miss, afterReset.CacheStatus);
        Assert.Equal(1, afterReset.Metrics.Requests);
    }

    [Fact]
    public async Task New_sessions_beyond_the_limit_are_turned_away()
    {
        var client = WithSetting("Cache:MaxSessions", "0");

        var response = await client.PostAsync($"/api/cache/{Guid.NewGuid()}/requests", null);

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal("Too many demo sessions are open. Try again in a moment.", problem?.Detail);
    }

    [Fact]
    public async Task An_idle_session_makes_room_for_a_new_one()
    {
        var clock = new ManualClock();
        var client = factory.WithWebHostBuilder(builder => builder
            .UseSetting("Cache:MaxSessions", "1")
            .UseSetting("Cache:SessionIdleSeconds", "120")
            .ConfigureTestServices(services => services.AddSingleton<TimeProvider>(clock))).CreateClient();
        var newcomer = Guid.NewGuid();
        await Query(client, Guid.NewGuid());

        clock.Advance(TimeSpan.FromSeconds(120));
        var tooEarly = await client.PostAsync($"/api/cache/{newcomer}/requests", null);
        clock.Advance(TimeSpan.FromSeconds(1));
        var afterIdle = await client.PostAsync($"/api/cache/{newcomer}/requests", null);

        Assert.Equal(HttpStatusCode.TooManyRequests, tooEarly.StatusCode);
        Assert.Equal(HttpStatusCode.OK, afterIdle.StatusCode);
    }

    [Fact]
    public async Task Names_the_source_and_the_cache_status_in_the_page_format()
    {
        var response = await factory.CreateClient().PostAsync($"/api/cache/{Guid.NewGuid()}/requests", null);

        Assert.StartsWith("""{"source":"postgresql","cacheStatus":"disabled",""", await response.Content.ReadAsStringAsync());
    }

    HttpClient WithSetting(string key, string value)
    {
        return factory.WithWebHostBuilder(builder => builder.UseSetting(key, value)).CreateClient();
    }

    static async Task<CacheResponse> Query(HttpClient client, Guid sessionId)
    {
        var response = await client.PostAsync($"/api/cache/{sessionId}/requests", null);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        return (await response.Content.ReadFromJsonAsync<CacheResponse>())!;
    }
}
