using System.Net;
using HonestWork.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace HonestWork.Api.Tests;

public class HealthTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task The_api_is_healthy_while_its_database_answers()
    {
        var response = await factory.CreateClient().GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task The_api_is_unhealthy_when_its_database_is_gone()
    {
        var ownDatabase = await TestDatabase.NameEmptyDatabase();
        var application = factory.WithWebHostBuilder(builder => builder.UseSetting("ConnectionStrings:HonestWork", ownDatabase));
        var client = application.CreateClient();
        await using var scope = application.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<HonestWorkDbContext>().Database.EnsureDeletedAsync();

        var response = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
    }

    [Fact]
    public async Task Health_answers_plain_http_in_production_and_ignores_the_rate_limit()
    {
        var client = factory.WithWebHostBuilder(builder => builder
            .UseEnvironment("Production")
            .UseSetting("RateLimiting:General:PermitLimit", "1"))
            .CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        await client.GetAsync("/health");
        var response = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
