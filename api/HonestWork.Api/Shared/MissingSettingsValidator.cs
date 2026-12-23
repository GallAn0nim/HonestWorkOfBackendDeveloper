using Microsoft.Extensions.Options;

namespace HonestWork.Api.Shared;

public class MissingSettingsValidator<TOptions>(IConfiguration configuration, string section) : IValidateOptions<TOptions> where TOptions : class
{
    public ValidateOptionsResult Validate(string? name, TOptions options)
    {
        var missing = MissingSettings(typeof(TOptions), configuration.GetSection(section)).ToList();

        if (missing.Count > 0)
        {
            return ValidateOptionsResult.Fail($"Add the missing settings to appsettings.json: {string.Join(", ", missing)}.");
        }

        return ValidateOptionsResult.Success;
    }

    private static IEnumerable<string> MissingSettings(Type type, IConfigurationSection parent)
    {
        foreach (var property in type.GetProperties())
        {
            var setting = parent.GetSection(property.Name);

            if (!setting.Exists())
            {
                yield return setting.Path;
            }
            else if (property.IsDefined(typeof(ValidateObjectMembersAttribute), inherit: false))
            {
                foreach (var nested in MissingSettings(property.PropertyType, setting))
                {
                    yield return nested;
                }
            }
        }
    }
}
