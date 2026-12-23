using System.ComponentModel.DataAnnotations;
using Microsoft.Extensions.Options;

namespace HonestWork.Api.Features.Cv;

public class CvOptions
{
    public const string Section = "Cv";

    [Required]
    public string DefaultLanguage { get; init; } = string.Empty;

    [ValidateObjectMembers]
    public CvPageOptions Page { get; init; } = new();

    [MinLength(1)]
    public Dictionary<string, CvLabels> Labels { get; init; } = [];
}
