using HonestWork.Api.Shared;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace HonestWork.Api.Features.Race;

[ApiController]
[Authorize]
[EnableRateLimiting(RateLimits.Heavy)]
[Route("api/race")]
public class RaceController(RaceService races, RaceQueueService queues) : ControllerBase
{
    [HttpGet("settings")]
    public ActionResult<RaceSettings> Settings()
    {
        return Ok(races.GetSettings());
    }

    [HttpPost("unsafe")]
    public async Task<ActionResult<RaceResult>> Unsafe(CancellationToken cancellationToken)
    {
        return Reply(await races.RunUnsafe(cancellationToken));
    }

    [HttpPost("atomic")]
    public async Task<ActionResult<RaceResult>> Atomic(CancellationToken cancellationToken)
    {
        return Reply(await races.RunAtomic(cancellationToken));
    }

    [HttpPost("queue")]
    public async Task<ActionResult<QueuedRace>> Enqueue(CancellationToken cancellationToken)
    {
        return Reply(await queues.Enqueue(cancellationToken));
    }

    [HttpPost("queue/{runId:guid}/process")]
    public async Task<ActionResult<RaceResult>> Process(Guid runId, CancellationToken cancellationToken)
    {
        return Reply(await queues.Process(runId, cancellationToken));
    }

    private ActionResult Reply<T>(Result<T> result)
    {
        if (result.IsFailure)
        {
            return this.ToProblem(result.Error);
        }

        return Ok(result.Value);
    }
}
