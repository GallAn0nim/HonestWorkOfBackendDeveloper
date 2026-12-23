using HonestWork.Api.Shared;

namespace HonestWork.Api.Features.Race;

public static class RaceFeature
{
    public static IServiceCollection AddRace(this IServiceCollection services)
    {
        services.AddValidatedOptions<RaceOptions>(RaceOptions.Section);
        services.AddScoped<ComicStore>();
        services.AddSingleton<RaceService>();

        return services.AddSingleton<RaceQueueService>();
    }
}
