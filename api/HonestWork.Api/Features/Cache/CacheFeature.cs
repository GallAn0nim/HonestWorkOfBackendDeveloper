using HonestWork.Api.Shared;

namespace HonestWork.Api.Features.Cache;

public static class CacheFeature
{
    public static IServiceCollection AddCache(this IServiceCollection services)
    {
        services.AddValidatedOptions<CacheOptions>(CacheOptions.Section);
        services.AddHybridCache();

        return services.AddSingleton<CacheService>();
    }
}
