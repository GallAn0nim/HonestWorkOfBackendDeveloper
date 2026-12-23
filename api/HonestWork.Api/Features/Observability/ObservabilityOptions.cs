using System.ComponentModel.DataAnnotations;

namespace HonestWork.Api.Features.Observability;

public class ObservabilityOptions : IValidatableObject
{
    public const string Section = "Observability";

    [Range(1, int.MaxValue)]
    public int LogHistorySize { get; init; }

    [Range(1, int.MaxValue)]
    public int LogFollowerBacklog { get; init; }

    [Range(1, int.MaxValue)]
    public int LogPageSize { get; init; }

    [Range(1, int.MaxValue)]
    public int LogMaxPageSize { get; init; }

    [Range(1, int.MaxValue)]
    public int MetricSampleCapacity { get; init; }

    [Range(1, int.MaxValue)]
    public int MetricsRangeSeconds { get; init; }

    [Range(1, int.MaxValue)]
    public int CurrentRpsSeconds { get; init; }

    [Range(1, int.MaxValue)]
    public int ChartPoints { get; init; }

    [Range(1, int.MaxValue)]
    public int TraceRunCapacity { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (LogPageSize > LogMaxPageSize)
        {
            yield return new ValidationResult($"{nameof(LogPageSize)} must not be greater than {nameof(LogMaxPageSize)}.");
        }

        if (!RequestMetrics.Ranges.Contains(MetricsRangeSeconds))
        {
            yield return new ValidationResult($"{nameof(MetricsRangeSeconds)} must be one of: {string.Join(", ", RequestMetrics.Ranges)}.");
        }
    }
}
