using System.Net;
using System.Net.Http.Json;
using HonestWork.Api.Features.Observability;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace HonestWork.Api.Tests;

public class ProblemDetailsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Theory]
    [InlineData("/api/auth/me", HttpStatusCode.Unauthorized)]
    [InlineData("/api/nothing-here", HttpStatusCode.NotFound)]
    public async Task Errors_without_a_body_become_problem_details(string url, HttpStatusCode expected)
    {
        var response = await factory.CreateClient().GetAsync(url);

        await AssertProblem(response, expected);
    }

    [Fact]
    public async Task A_rate_limit_answers_with_problem_details()
    {
        var client = factory.WithWebHostBuilder(builder => builder.UseSetting("RateLimiting:General:PermitLimit", "1")).CreateClient();
        await client.GetAsync("/api/auth/me");

        var response = await client.GetAsync("/api/auth/me");

        await AssertProblem(response, HttpStatusCode.TooManyRequests);
    }

    [Fact]
    public async Task An_unexpected_exception_is_logged_once_and_keeps_its_details_out_of_the_answer()
    {
        var broken = factory.WithWebHostBuilder(builder => builder
            .ConfigureTestServices(services => services.AddSingleton<IStartupFilter, FailingEndpoint>()));

        var response = await broken.CreateClient().GetAsync(FailingEndpoint.Path);

        await AssertProblem(response, HttpStatusCode.InternalServerError);
        Assert.DoesNotContain(FailingEndpoint.InternalDetail, await response.Content.ReadAsStringAsync());
        var history = broken.Services.GetRequiredService<LogStream>().Page(null, null);
        Assert.False(history.IsFailure);
        Assert.Single(history.Value, entry => entry.Level == LogSeverity.Error);
    }

    static async Task AssertProblem(HttpResponseMessage response, HttpStatusCode expected)
    {
        Assert.Equal(expected, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal((int)expected, problem?.Status);
        Assert.Null(problem?.Detail);
    }
}

public class FailingEndpoint : IStartupFilter
{
    public const string Path = "/failing";
    public const string InternalDetail = "internal-detail";

    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
    {
        return app =>
        {
            next(app);
            app.Map(Path, branch => branch.Run(_ => throw new InvalidOperationException(InternalDetail)));
        };
    }
}
