using HonestWork.Api.Shared;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HonestWork.Api.Features.Cache;

[ApiController]
[Authorize]
[Route("api/cache")]
public class CacheController(CacheService service) : ControllerBase
{
    [HttpGet("settings")]
    public ActionResult<CacheSettings> Settings()
    {
        return Ok(service.GetSettings());
    }

    [HttpPost("{sessionId:guid}/requests")]
    public async Task<ActionResult<CacheResponse>> Query(Guid sessionId, CancellationToken cancellationToken)
    {
        var result = await service.Query(sessionId, cancellationToken);

        if (result.IsFailure)
        {
            return this.ToProblem(result.Error);
        }

        return Ok(result.Value);
    }

    [HttpPost("{sessionId:guid}/reset")]
    public async Task<ActionResult<CacheMetrics>> Reset(Guid sessionId)
    {
        return Ok(await service.Reset(sessionId));
    }
}
