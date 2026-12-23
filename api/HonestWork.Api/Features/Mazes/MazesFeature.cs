using HonestWork.Api.Shared;

namespace HonestWork.Api.Features.Mazes;

public static class MazesFeature
{
    public static IServiceCollection AddMazes(this IServiceCollection services)
    {
        services.AddValidatedOptions<MazeOptions>(MazeOptions.Section);

        return services.AddSingleton<MazeService>();
    }
}
