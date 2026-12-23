using Microsoft.Extensions.Configuration;

namespace HonestWork.Api.Tests;

public static class AppSettings
{
    private static readonly IConfiguration Configuration = new ConfigurationBuilder()
        .SetBasePath(AppContext.BaseDirectory)
        .AddJsonFile("appsettings.json")
        .Build();

    public static TOptions Read<TOptions>(string section)
    {
        return Configuration.GetRequiredSection(section).Get<TOptions>()
            ?? throw new InvalidOperationException($"The section '{section}' is empty.");
    }
}
