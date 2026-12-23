using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace HonestWork.Api.Data;

public class DatabaseHealthCheck(HonestWorkDbContext database) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        if (await database.Database.CanConnectAsync(cancellationToken))
        {
            return HealthCheckResult.Healthy();
        }

        return new HealthCheckResult(context.Registration.FailureStatus, "The database does not answer.");
    }
}
