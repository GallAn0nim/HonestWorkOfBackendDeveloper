using System.ComponentModel.DataAnnotations;

namespace HonestWork.Api.Features.Cv;

public class CvLabels
{
    [Required]
    public string Skills { get; init; } = string.Empty;

    [Required]
    public string Experience { get; init; } = string.Empty;

    [Required]
    public string Education { get; init; } = string.Empty;

    [Required]
    public string Languages { get; init; } = string.Empty;

    [Required]
    public string Thesis { get; init; } = string.Empty;

    [Required]
    public string Technologies { get; init; } = string.Empty;

    [Required]
    public string Present { get; init; } = string.Empty;
}
