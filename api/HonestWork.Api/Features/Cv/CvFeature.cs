using HonestWork.Api.Shared;

namespace HonestWork.Api.Features.Cv;

public static class CvFeature
{
    public static IServiceCollection AddCv(this IServiceCollection services)
    {
        services.AddValidatedOptions<CvOptions>(CvOptions.Section);

        return services.AddScoped<CvService>();
    }
}
