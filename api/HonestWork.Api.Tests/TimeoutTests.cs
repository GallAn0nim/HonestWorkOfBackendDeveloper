using System.Net;
using System.Net.Http.Json;
using HonestWork.Api.Features.Race;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Npgsql;

namespace HonestWork.Api.Tests;

public class TimeoutTests(SignedInFactory factory) : IClassFixture<SignedInFactory>
{
    [Fact]
    public async Task A_sales_query_that_runs_out_of_time_is_turned_away()
    {
        var database = await TestDatabase.NameEmptyDatabase();
        var client = ImpatientClient(database);
        await using var locked = await Lock(database, """LOCK TABLE "SalesOrders" """);

        var response = await client.PostAsync($"/api/cache/{Guid.NewGuid()}/requests", null);

        await AssertTurnedAway(response, "The database is busy. Try again in a moment.");
    }

    [Fact]
    public async Task Races_that_run_out_of_time_are_turned_away()
    {
        var database = await TestDatabase.NameEmptyDatabase();
        var client = ImpatientClient(database);
        var queued = await client.PostAsync("/api/race/queue", null);
        var run = await queued.Content.ReadFromJsonAsync<QueuedRace>();
        await using var locked = await Lock(database, """LOCK TABLE "RaceComics" """);

        var responses = await Task.WhenAll(
            client.PostAsync("/api/race/atomic", null),
            client.PostAsync($"/api/race/queue/{run!.RunId}/process", null));

        foreach (var response in responses)
        {
            await AssertTurnedAway(response, "Too many races are running. Try again in a moment.");
        }
    }

    HttpClient ImpatientClient(string database)
    {
        return factory.WithWebHostBuilder(builder => builder
            .UseSetting("ConnectionStrings:HonestWork", database)
            .UseSetting("Cache:QueryTimeoutSeconds", "1")
            .UseSetting("Race:TimeoutSeconds", "1")).CreateClient();
    }

    static async Task<NpgsqlConnection> Lock(string database, string statement)
    {
        var connection = new NpgsqlConnection(database);
        await connection.OpenAsync();
        await connection.BeginTransactionAsync();
        await using var command = new NpgsqlCommand(statement, connection);
        await command.ExecuteNonQueryAsync();

        return connection;
    }

    static async Task AssertTurnedAway(HttpResponseMessage response, string detail)
    {
        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal(detail, problem?.Detail);
    }
}
