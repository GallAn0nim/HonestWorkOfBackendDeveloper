using System.ComponentModel.DataAnnotations;

namespace HonestWork.Api.Features.Cache;

public class CacheOptions
{
    public const string Section = "Cache";

    [Range(1, int.MaxValue)]
    public int ActivateAtRps { get; init; }

    [Range(1, int.MaxValue)]
    public int EntrySeconds { get; init; }

    [Range(1, int.MaxValue)]
    public int SessionIdleSeconds { get; init; }

    [Range(0, int.MaxValue)]
    public int MaxSessions { get; init; }

    [Range(1, int.MaxValue)]
    public int MaxConcurrentQueries { get; init; }

    [Range(1, int.MaxValue)]
    public int QueryTimeoutSeconds { get; init; }
}
