using HonestWork.Api.Shared;
using Microsoft.Extensions.Options;

namespace HonestWork.Api.Features.Mazes;

public class MazeService(IOptions<MazeOptions> options, ILogger<MazeService> logger)
{
    private const int MinRacers = 2;

    private readonly MazeOptions settings = options.Value;

    public Result<AlgorithmsResponse> GetAlgorithms()
    {
        return new AlgorithmsResponse(MazeSolvers.Solvers.Keys.ToList());
    }

    public Result<MazeGeneration> GenerateMaze(int? seed)
    {
        var generation = MazeGenerator.GenerateWithSteps(settings, seed);
        logger.Generated(generation.Maze.Seed, settings.Width, settings.Height, generation.Steps.Count);

        return generation;
    }

    public Result<MazeResponse> Solve(MazeRequest request)
    {
        if (request.Algorithm is null || !MazeSolvers.Solvers.TryGetValue(request.Algorithm, out var solve))
        {
            return new ValidationError("algorithm", $"Use one of: {string.Join(", ", MazeSolvers.Solvers.Keys)}.");
        }

        if (request.Seed is null)
        {
            return new ValidationError("seed", "Send the seed of a maze from GET /api/maze/generation.");
        }

        var steps = solve(MazeGenerator.GenerateWithSteps(settings, request.Seed).Maze, settings).ToList();
        logger.Solved(request.Algorithm, request.Seed.Value, StepsOf(MazeStepType.Visit, steps), StepsOf(MazeStepType.Path, steps));

        return new MazeResponse(request.Algorithm, steps);
    }

    public Result<MazeRaceResponse> Race(MazeRaceRequest request)
    {
        if (request.Algorithms is null || request.Algorithms.Length < MinRacers || request.Algorithms.Distinct().Count() != request.Algorithms.Length)
        {
            return new ValidationError("algorithms", $"Send at least {MinRacers} different algorithms.");
        }

        var algorithms = request.Algorithms.OfType<string>().Where(MazeSolvers.Solvers.ContainsKey).ToList();

        if (algorithms.Count != request.Algorithms.Length)
        {
            return new ValidationError("algorithms", $"Use only: {string.Join(", ", MazeSolvers.Solvers.Keys)}.");
        }

        var maze = MazeGenerator.Generate(settings, request.Seed);
        var racers = algorithms.Select(algorithm => new MazeRacer(algorithm, MazeSolvers.Solvers[algorithm](maze, settings).ToList())).ToList();
        var finishers = racers.Where(racer => ReachesExit(racer, maze)).ToList();
        var fewestVisits = finishers.Select(Visits).DefaultIfEmpty().Min();
        var winners = finishers.Where(racer => Visits(racer) == fewestVisits).Select(racer => racer.Algorithm).ToList();
        logger.Raced(maze.Seed, racers.Count, winners.Count > 0 ? string.Join(" and ", winners) : "nobody");

        return new MazeRaceResponse(maze, racers, winners);
    }

    private static int Visits(MazeRacer racer)
    {
        return StepsOf(MazeStepType.Visit, racer.Steps);
    }

    private static int StepsOf(MazeStepType type, List<MazeStep> steps)
    {
        return steps.Count(step => step.Type == type);
    }

    private static bool ReachesExit(MazeRacer racer, Maze maze)
    {
        return racer.Steps is [.., var last] && last.Type == MazeStepType.Path && last.Index == maze.Exit;
    }
}
