namespace HonestWork.Api.Features.Mazes.Solvers;

public static class AStarSearch
{
    public static IEnumerable<MazeStep> Solve(Maze maze)
    {
        return BestFirstSearch.Solve(maze, (walked, distanceToExit) => walked + distanceToExit);
    }
}
