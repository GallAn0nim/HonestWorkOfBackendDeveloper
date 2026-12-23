using System.Net;
using System.Net.Http.Json;
using HonestWork.Api.Features.Race;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace HonestWork.Api.Tests;

public class RaceTests(SignedInFactory factory) : IClassFixture<SignedInFactory>
{
    readonly HttpClient client = factory.CreateClient();

    [Fact]
    public async Task Settings_tell_the_configured_customers_and_the_comics_for_sale()
    {
        var visitor = WithSetting("Race:Customers", "7");

        var settings = await visitor.GetFromJsonAsync<RaceSettings>("/api/race/settings");

        Assert.Equal(new RaceSettings(Customers: 7, Comics: 1), settings);
    }

    [Fact]
    public async Task Atomic_sells_the_only_comic_to_exactly_one_customer()
    {
        var result = await Race("/api/race/atomic");

        Assert.Equal(1, result.Success);
        Assert.Equal(19, result.Rejected);
        Assert.Equal(1, result.Orders);
        Assert.Equal(0, result.StockLeft);
        Assert.Single(result.Purchases, bought => bought);
    }

    [Fact]
    public async Task Unsafe_oversells_when_every_customer_reads_the_stock_first()
    {
        var result = await Race("/api/race/unsafe");

        Assert.True(result.Success > 1);
        Assert.Equal(result.Success, result.Orders);
        Assert.Equal(0, result.StockLeft);
    }

    [Fact]
    public async Task Queue_sells_the_only_comic_to_exactly_one_customer()
    {
        var queued = await client.PostAsync("/api/race/queue", null);
        var run = await queued.Content.ReadFromJsonAsync<QueuedRace>();
        var result = await Race($"/api/race/queue/{run!.RunId}/process");

        Assert.Equal(20, run.Queued);
        Assert.Equal(1, result.Success);
        Assert.Equal(1, result.Orders);
        Assert.Equal(0, result.StockLeft);
    }

    [Fact]
    public async Task A_queue_is_processed_only_once()
    {
        var queued = await client.PostAsync("/api/race/queue", null);
        var run = await queued.Content.ReadFromJsonAsync<QueuedRace>();
        await Race($"/api/race/queue/{run!.RunId}/process");

        var again = await client.PostAsync($"/api/race/queue/{run.RunId}/process", null);

        await AssertRejected(again, HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Processing_an_unknown_queue_is_rejected()
    {
        var response = await client.PostAsync($"/api/race/queue/{Guid.NewGuid()}/process", null);

        await AssertRejected(response, HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Races_beyond_the_concurrency_limit_are_turned_away()
    {
        var busy = WithSetting("Race:MaxConcurrentRaces", "0");

        var response = await busy.PostAsync("/api/race/atomic", null);

        await AssertRejected(response, HttpStatusCode.TooManyRequests);
    }

    [Fact]
    public async Task Queues_beyond_the_pending_limit_are_turned_away()
    {
        var busy = WithSetting("Race:MaxPendingQueues", "0");

        var response = await busy.PostAsync("/api/race/queue", null);

        await AssertRejected(response, HttpStatusCode.TooManyRequests);
    }

    [Fact]
    public async Task An_expired_queue_makes_room_for_a_new_one_and_can_no_longer_be_processed()
    {
        var clock = new ManualClock();
        var visitor = factory.WithWebHostBuilder(builder => builder
            .UseSetting("Race:MaxPendingQueues", "1")
            .UseSetting("Race:PendingQueueSeconds", "60")
            .ConfigureTestServices(services => services.AddSingleton<TimeProvider>(clock))).CreateClient();
        var queued = await visitor.PostAsync("/api/race/queue", null);
        var expired = await queued.Content.ReadFromJsonAsync<QueuedRace>();

        clock.Advance(TimeSpan.FromSeconds(60));
        await AssertRejected(await visitor.PostAsync("/api/race/queue", null), HttpStatusCode.TooManyRequests);
        clock.Advance(TimeSpan.FromSeconds(1));
        var next = await visitor.PostAsync("/api/race/queue", null);

        Assert.Equal(HttpStatusCode.OK, next.StatusCode);
        await AssertRejected(await visitor.PostAsync($"/api/race/queue/{expired!.RunId}/process", null), HttpStatusCode.NotFound);
    }

    async Task<RaceResult> Race(string url)
    {
        var response = await client.PostAsync(url, null);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        return (await response.Content.ReadFromJsonAsync<RaceResult>())!;
    }

    HttpClient WithSetting(string key, string value)
    {
        return factory.WithWebHostBuilder(builder => builder.UseSetting(key, value)).CreateClient();
    }

    static async Task AssertRejected(HttpResponseMessage response, HttpStatusCode expected)
    {
        Assert.Equal(expected, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.False(string.IsNullOrEmpty(problem?.Detail));
    }
}
