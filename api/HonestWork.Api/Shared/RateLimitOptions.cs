using System.ComponentModel.DataAnnotations;
using Microsoft.Extensions.Options;

namespace HonestWork.Api.Shared;

public class RateLimitOptions
{
    public const string Section = "RateLimiting";

    [ValidateObjectMembers]
    public FixedWindowLimit General { get; init; } = new();

    [ValidateObjectMembers]
    public FixedWindowLimit Auth { get; init; } = new();

    [ValidateObjectMembers]
    public FixedWindowLimit Heavy { get; init; } = new();

    [Range(1, int.MaxValue)]
    public int LogStreamConnections { get; init; }
}
