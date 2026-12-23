using System.ComponentModel.DataAnnotations;

namespace HonestWork.Api.Features.Observability;

public class ObservabilityOptions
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
}
