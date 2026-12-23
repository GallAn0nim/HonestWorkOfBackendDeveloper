using HonestWork.Api.Features.Cache;
using HonestWork.Api.Features.Cv;
using HonestWork.Api.Features.Mazes;
using HonestWork.Api.Features.Race;
using HonestWork.Api.Features.Sorting;
using HonestWork.Api.Shared;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace HonestWork.Api.Tests;

public class SettingsTests(SignedInFactory factory) : IClassFixture<SignedInFactory>
{
    const string UnreachableDatabase = "Host=127.0.0.1;Port=1;Database=none";

    [Theory]
    [InlineData("Auth:SuggestionCount", "0")]
    [InlineData("Sorting:MaxItems", "0")]
    [InlineData("Sorting:SmallestValue", "100")]
    [InlineData("Sorting:DefaultCount", "33")]
    [InlineData("Maze:Width", "0")]
    [InlineData("Cache:EntrySeconds", "0")]
    [InlineData("Race:Customers", "0")]
    [InlineData("Observability:LogHistorySize", "0")]
    [InlineData("Observability:LogPageSize", "101")]
    [InlineData("Observability:MetricsRangeSeconds", "120")]
    [InlineData("Cv:Page:WidthMm", "0")]
    [InlineData("Cv:DefaultLanguage", "xx")]
    [InlineData("Cv:Labels:en:Skills", "")]
    [InlineData("RateLimiting:Heavy:PermitLimit", "0")]
    public void An_invalid_setting_stops_the_application_before_it_touches_the_database(string key, string value)
    {
        var broken = factory.WithWebHostBuilder(builder => builder
            .UseSetting(key, value)
            .UseSetting("ConnectionStrings:HonestWork", UnreachableDatabase));

        Assert.Throws<OptionsValidationException>(() => broken.CreateClient());
    }

    [Fact]
    public void The_default_language_may_be_written_in_capitals()
    {
        var capitals = factory.WithWebHostBuilder(builder => builder.UseSetting("Cv:DefaultLanguage", "EN"));

        capitals.CreateClient();
    }

    [Fact]
    public void A_missing_setting_is_named_even_when_zero_would_be_valid()
    {
        AssertNamed<CacheOptions>(CacheOptions.Section, "Cache:MaxSessions");
        AssertNamed<RaceOptions>(RaceOptions.Section, "Race:MaxConcurrentRaces");
        AssertNamed<MazeOptions>(MazeOptions.Section, "Maze:AdditionalPassagesPercent");
        AssertNamed<SortingOptions>(SortingOptions.Section, "Sorting:SmallestValue");
        AssertNamed<CvOptions>(CvOptions.Section, "Cv:Page:Margin");
    }

    static void AssertNamed<TOptions>(string section, string missingKey) where TOptions : class
    {
        var settings = AppSettings.All.Where(setting => setting.Key != missingKey);
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
        using var services = new ServiceCollection()
            .AddSingleton<IConfiguration>(configuration)
            .AddValidatedOptions<TOptions>(section)
            .BuildServiceProvider();

        var error = Assert.Throws<OptionsValidationException>(() => services.GetRequiredService<IOptions<TOptions>>().Value);

        Assert.Contains(missingKey, error.Message);
    }
}
