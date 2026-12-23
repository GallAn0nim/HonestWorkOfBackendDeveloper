using System.ComponentModel.DataAnnotations;
using Microsoft.Extensions.Options;

namespace HonestWork.Api.Features.Cv;

public class CvOptions : IValidatableObject
{
    public const string Section = "Cv";

    [Required]
    public string DefaultLanguage { get; init; } = string.Empty;

    [ValidateObjectMembers]
    public CvPageOptions Page { get; init; } = new();

    [MinLength(1)]
    public Dictionary<string, CvLabels> Labels { get; init; } = [];

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (!Labels.ContainsKey(DefaultLanguage.ToLowerInvariant()))
        {
            yield return new ValidationResult($"{nameof(Labels)} must contain the {nameof(DefaultLanguage)} '{DefaultLanguage}'.");
        }

        foreach (var (language, labels) in Labels)
        {
            var errors = new List<ValidationResult>();
            Validator.TryValidateObject(labels, new ValidationContext(labels), errors, validateAllProperties: true);

            foreach (var error in errors)
            {
                yield return new ValidationResult($"{nameof(Labels)}:{language}: {error.ErrorMessage}");
            }
        }
    }
}
