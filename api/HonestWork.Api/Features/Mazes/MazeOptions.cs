using System.ComponentModel.DataAnnotations;

namespace HonestWork.Api.Features.Mazes;

public class MazeOptions
{
    public const string Section = "Maze";

    [Range(MazeGenerator.MinSize, int.MaxValue)]
    public int Width { get; init; }

    [Range(MazeGenerator.MinSize, int.MaxValue)]
    public int Height { get; init; }

    [Range(0, 100)]
    public int AdditionalPassagesPercent { get; init; }

    [Range(1, int.MaxValue)]
    public int DrunkMouseMaxMoves { get; init; }

    [Range(1, int.MaxValue)]
    public int WallHuggerMaxMoves { get; init; }
}
