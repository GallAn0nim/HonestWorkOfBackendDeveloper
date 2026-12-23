using System.ComponentModel.DataAnnotations;

namespace HonestWork.Api.Features.Sorting;

public class SortingOptions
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
}
