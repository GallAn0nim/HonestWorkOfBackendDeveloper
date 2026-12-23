namespace HonestWork.Api.Features.Mazes;

public record MazeStep(MazeStepType Type, int Index)
{
    public static MazeStep Visit(int index)
    {
        return new(MazeStepType.Visit, index);
    }

    public static MazeStep Path(int index)
    {
        return new(MazeStepType.Path, index);
    }
}
