namespace HonestWork.Api.Features.Mazes;

[Flags]
public enum Walls
{
    None = 0,
    North = 1,
    East = 2,
    South = 4,
    West = 8,
    All = North | East | South | West,
}
