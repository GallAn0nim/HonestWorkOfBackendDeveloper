using Microsoft.Extensions.Options;

namespace HonestWork.Api.Shared;

public static class OptionsRegistration
{
    public static IServiceCollection AddValidatedOptions<TOptions>(this IServiceCollection services, string section) where TOptions : class
    {
        services.AddOptions<TOptions>()
            .BindConfiguration(section)
            .ValidateDataAnnotations()
            .ValidateOnStart();

        return services.AddSingleton<IValidateOptions<TOptions>>(provider =>
            new MissingSettingsValidator<TOptions>(provider.GetRequiredService<IConfiguration>(), section));
    }
}
