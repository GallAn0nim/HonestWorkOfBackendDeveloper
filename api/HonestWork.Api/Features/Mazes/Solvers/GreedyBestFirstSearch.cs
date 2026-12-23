namespace HonestWork.Api.Features.Mazes.Solvers;

public static class GreedyBestFirstSearch
{
    public static IEnumerable<MazeStep> Solve(Maze maze)
    {
        return BestFirstSearch.Solve(maze, (_, distanceToExit) => distanceToExit);
    }
}
