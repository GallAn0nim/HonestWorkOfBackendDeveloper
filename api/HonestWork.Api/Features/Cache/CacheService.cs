using System.Collections.Concurrent;
using HonestWork.Api.Data;
using HonestWork.Api.Shared;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Hybrid;
using Microsoft.Extensions.Options;

namespace HonestWork.Api.Features.Cache;

public class CacheService(IOptions<CacheOptions> options, IServiceScopeFactory scopes, HybridCache cache, TimeProvider time, ILogger<CacheService> logger)
{
    private readonly CacheOptions settings = options.Value;
    private readonly ConcurrentDictionary<Guid, CacheSession> sessions = new();
    private readonly SemaphoreSlim queryLimit = new(options.Value.MaxConcurrentQueries);
    private readonly HybridCacheEntryOptions entryOptions = new()
    {
        Expiration = TimeSpan.FromSeconds(options.Value.EntrySeconds),
        LocalCacheExpiration = TimeSpan.FromSeconds(options.Value.EntrySeconds),
        Flags = HybridCacheEntryFlags.DisableDistributedCache,
    };

    public CacheSettings GetSettings()
    {
        return new CacheSettings(settings.ActivateAtRps, settings.EntrySeconds, settings.MaxConcurrentQueries, settings.SessionIdleSeconds);
    }

    public async Task<Result<CacheResponse>> Query(Guid sessionId, CancellationToken cancellationToken)
    {
        await RemoveIdleSessions();

        if (!sessions.ContainsKey(sessionId) && sessions.Count >= settings.MaxSessions)
        {
            logger.SessionLimitReached(settings.MaxSessions);

            return new Error(ErrorKind.LimitReached, "Too many demo sessions are open. Try again in a moment.");
        }

        var started = time.GetTimestamp();
        var now = time.GetMonotonicMilliseconds();
        var session = sessions.GetOrAdd(sessionId, _ => new CacheSession(now));
        var recorded = session.Record(now, settings);
        var metrics = recorded.Metrics;

        if (recorded.Switched)
        {
            LogCacheSwitch(sessionId, metrics);
        }

        try
        {
            var report = await ReadReport(sessionId, session, metrics.CacheActive, cancellationToken);
            var latency = time.GetElapsedTime(started).TotalMilliseconds;
            logger.ReportServed(sessionId, report.Source, report.CacheStatus, latency);

            return new CacheResponse(report.Source, report.CacheStatus, latency, metrics, report.Rows);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            logger.QueryTimedOut(sessionId, settings.QueryTimeoutSeconds);

            return new Error(ErrorKind.LimitReached, "The database is busy. Try again in a moment.");
        }
    }

    public async Task<CacheMetrics> Reset(Guid sessionId)
    {
        await RemoveSession(sessionId);

        return CacheMetrics.Empty;
    }

    private async Task RemoveSession(Guid sessionId)
    {
        sessions.TryRemove(sessionId, out _);
        await cache.RemoveAsync(KeyOf(sessionId));
    }

    private static string KeyOf(Guid sessionId)
    {
        return $"sales:{sessionId}";
    }

    private async Task RemoveIdleSessions()
    {
        var idleSince = time.GetMonotonicMilliseconds() - settings.SessionIdleSeconds * 1000L;
        var idle = sessions.Where(entry => entry.Value.LastSeen < idleSince).Select(entry => entry.Key).ToList();

        foreach (var sessionId in idle)
        {
            await RemoveSession(sessionId);
        }

        if (idle.Count > 0)
        {
            logger.IdleSessionsEvicted(idle.Count);
        }
    }

    private void LogCacheSwitch(Guid sessionId, CacheMetrics metrics)
    {
        if (metrics.CacheActive)
        {
            logger.CacheEnabled(sessionId, metrics.Rps);

            return;
        }

        logger.CacheDisabled(sessionId, metrics.Rps);
    }

    private async Task<SalesReport> ReadReport(Guid sessionId, CacheSession session, bool cacheActive, CancellationToken cancellationToken)
    {
        if (!cacheActive)
        {
            return new SalesReport(await QuerySales(session, cancellationToken), ReportSource.PostgreSql, CacheStatus.Disabled);
        }

        var queried = false;
        var rows = await cache.GetOrCreateAsync(KeyOf(sessionId), async token =>
        {
            queried = true;

            return await QuerySales(session, token);
        }, entryOptions, cancellationToken: cancellationToken);

        return queried
            ? new SalesReport(rows, ReportSource.PostgreSql, CacheStatus.Miss)
            : new SalesReport(rows, ReportSource.Cache, CacheStatus.Hit);
    }

    private async Task<SalesRow[]> QuerySales(CacheSession session, CancellationToken cancellationToken)
    {
        using var budget = TimeBudget.Start(settings.QueryTimeoutSeconds, cancellationToken);
        await queryLimit.WaitAsync(budget.Token);

        try
        {
            using var scope = scopes.CreateScope();
            var database = scope.ServiceProvider.GetRequiredService<HonestWorkDbContext>();
            session.CountQuery();

            return await database.Database.SqlQuery<SalesRow>($"""
                SELECT c."Name" AS "Category", COUNT(*) AS "Orders", SUM(o."Quantity"::bigint * p."PriceCents") AS "Revenue"
                FROM "SalesOrders" o
                JOIN "SalesProducts" p ON p."Id" = o."ProductId"
                JOIN "SalesCategories" c ON c."Id" = p."CategoryId"
                GROUP BY c."Name"
                ORDER BY "Revenue" DESC
                """).ToArrayAsync(budget.Token);
        }
        finally
        {
            queryLimit.Release();
        }
    }

    private sealed record SalesReport(SalesRow[] Rows, ReportSource Source, CacheStatus CacheStatus);
}
