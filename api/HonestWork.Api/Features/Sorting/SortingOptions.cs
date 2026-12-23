using System.ComponentModel.DataAnnotations;

namespace HonestWork.Api.Features.Sorting;

public class SortingOptions : IValidatableObject
{
    public const string Section = "Sorting";

    [Range(1, int.MaxValue)]
    public int MaxItems { get; init; }

    public int SmallestValue { get; init; }

    public int LargestValue { get; init; }

    [Range(1, int.MaxValue)]
    public int DefaultCount { get; init; }

    [Range(1, int.MaxValue)]
    public int MaxSteps { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (SmallestValue > LargestValue)
        {
            yield return new ValidationResult($"{nameof(SmallestValue)} must not be greater than {nameof(LargestValue)}.");
        }

        if (DefaultCount > MaxItems)
        {
            yield return new ValidationResult($"{nameof(DefaultCount)} must not be greater than {nameof(MaxItems)}.");
        }
    }
}
