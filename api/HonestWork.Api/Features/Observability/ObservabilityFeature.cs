using HonestWork.Api.Shared;

namespace HonestWork.Api.Features.Observability;

public static class ObservabilityFeature
{
    public static WebApplicationBuilder AddObservability(this WebApplicationBuilder builder)
    {
        builder.Services.AddValidatedOptions<ObservabilityOptions>(ObservabilityOptions.Section);
        builder.Services.AddSingleton<LogStream>();
        builder.Services.AddSingleton<ILoggerProvider, LogStreamLoggerProvider>();
        builder.Services.AddSingleton<RequestMetrics>();
        builder.Services.AddSingleton<RaceTraces>();
        builder.Logging.AddFilter<LogStreamLoggerProvider>(null, LogLevel.None);
        builder.Logging.AddFilter<LogStreamLoggerProvider>("HonestWork", LogLevel.Information);
        builder.Logging.AddFilter<LogStreamLoggerProvider>("Microsoft.AspNetCore.Diagnostics", LogLevel.Error);
        builder.Logging.AddFilter<LogStreamLoggerProvider>("Microsoft.AspNetCore.Server.Kestrel", LogLevel.Error);

        return builder;
    }

    // Both listen from the moment they are created, so they must exist before the first request.
    public static void StartObservability(this WebApplication app)
    {
        app.Services.GetRequiredService<RequestMetrics>();
        app.Services.GetRequiredService<RaceTraces>();
    }
}
