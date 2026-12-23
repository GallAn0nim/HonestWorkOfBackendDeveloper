using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Options;

namespace HonestWork.Api.Tests;

public class SettingsTests(SignedInFactory factory) : IClassFixture<SignedInFactory>
{
    [Theory]
    [InlineData("Auth:SuggestionCount")]
    [InlineData("Sorting:MaxItems")]
    [InlineData("Maze:Width")]
    [InlineData("Cache:EntrySeconds")]
    [InlineData("Race:Customers")]
    [InlineData("Observability:LogHistorySize")]
    [InlineData("Cv:Page:WidthMm")]
    [InlineData("RateLimiting:Heavy:PermitLimit")]
    public void An_invalid_setting_stops_the_application(string key)
    {
        var broken = factory.WithWebHostBuilder(builder => builder.UseSetting(key, "0"));

        Assert.Throws<OptionsValidationException>(() => broken.CreateClient());
    }
}
