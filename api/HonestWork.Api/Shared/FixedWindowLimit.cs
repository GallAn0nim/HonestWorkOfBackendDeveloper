using System.ComponentModel.DataAnnotations;

namespace HonestWork.Api.Shared;

public class FixedWindowLimit
{
    [Range(1, int.MaxValue)]
    public int PermitLimit { get; init; }

    [Range(1, int.MaxValue)]
    public int WindowSeconds { get; init; }
}
