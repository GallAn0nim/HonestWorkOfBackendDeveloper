using System.ComponentModel.DataAnnotations;

namespace HonestWork.Api.Features.Cv;

public class CvPageOptions
{
    [Range(1, float.MaxValue)]
    public float WidthMm { get; init; }

    [Range(1, float.MaxValue)]
    public float HeightMm { get; init; }

    [Range(0, float.MaxValue)]
    public float Margin { get; init; }

    [Range(1, float.MaxValue)]
    public float FontSize { get; init; }
}
