using System.Net;
using Microsoft.AspNetCore.Hosting;

namespace HonestWork.Api.Tests;

public class CvEndpointTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    readonly HttpClient client = factory.CreateClient();

    [Fact]
    public async Task Serves_the_pdf_for_viewing_in_the_browser()
    {
        var response = await client.GetAsync("/api/cv");

        response.EnsureSuccessStatusCode();
        Assert.Equal("application/pdf", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("inline", response.Content.Headers.ContentDisposition?.DispositionType);
        Assert.Equal("CV-en.pdf", response.Content.Headers.ContentDisposition?.FileName);
    }

    [Fact]
    public async Task A_supported_language_without_a_cv_is_not_found()
    {
        string[] labels = ["Skills", "Experience", "Education", "Languages", "Thesis", "Technologies", "Present"];
        var client = factory.WithWebHostBuilder(builder =>
        {
            foreach (var label in labels)
            {
                builder.UseSetting($"Cv:Labels:de:{label}", label);
            }
        }).CreateClient();

        var response = await client.GetAsync("/api/cv?language=de");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task An_unsupported_language_is_invalid_input()
    {
        var response = await client.GetAsync("/api/cv?language=xx");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
