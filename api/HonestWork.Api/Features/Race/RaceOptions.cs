using System.ComponentModel.DataAnnotations;

namespace HonestWork.Api.Features.Race;

public class RaceOptions
{
    public const string Section = "Race";

    [Range(1, int.MaxValue)]
    public int Customers { get; init; }

    [Range(0, int.MaxValue)]
    public int MaxConcurrentRaces { get; init; }

    [Range(0, int.MaxValue)]
    public int MaxPendingQueues { get; init; }

    [Range(1, int.MaxValue)]
    public int PendingQueueSeconds { get; init; }

    [Range(1, int.MaxValue)]
    public int ComicRetentionMinutes { get; init; }

    [Range(1, int.MaxValue)]
    public int TimeoutSeconds { get; init; }
}
