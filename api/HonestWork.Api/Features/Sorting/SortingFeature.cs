using HonestWork.Api.Shared;

namespace HonestWork.Api.Features.Sorting;

public static class SortingFeature
{
    public static IServiceCollection AddSorting(this IServiceCollection services)
    {
        services.AddValidatedOptions<SortingOptions>(SortingOptions.Section);

        return services.AddSingleton<SortingService>();
    }
}
