using HonestWork.Api.Shared;
using Microsoft.Extensions.Options;

namespace HonestWork.Api.Features.Race;

public class RaceService(IOptions<RaceOptions> options, IServiceScopeFactory scopes, TimeProvider time, ILogger<RaceService> logger)
{
    private const string UnsafeMode = "unsafe";
    private const string AtomicMode = "atomic";

    private readonly RaceOptions settings = options.Value;
    private readonly SemaphoreSlim raceLimit = new(options.Value.MaxConcurrentRaces);

    public RaceSettings GetSettings()
    {
        return new RaceSettings(settings.Customers, ComicStore.CopiesForSale);
    }

    public Task<Result<RaceResult>> RunUnsafe(CancellationToken cancellationToken)
    {
        var everyoneRead = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var reads = 0;

        return Race(async (store, comicId, customer, token) =>
        {
            var stock = await store.ReadStock(comicId, token);

            if (Interlocked.Increment(ref reads) == settings.Customers)
            {
                everyoneRead.SetResult();
            }

            await everyoneRead.Task.WaitAsync(token);

            return await store.BuyIfInStock(comicId, customer, stock, token);
        }, UnsafeMode, cancellationToken);
    }

    public Task<Result<RaceResult>> RunAtomic(CancellationToken cancellationToken)
    {
        return Race((store, comicId, customer, token) => store.BuyAtomically(comicId, customer, token), AtomicMode, cancellationToken);
    }

    private async Task<Result<RaceResult>> Race(Func<ComicStore, Guid, int, CancellationToken, Task<bool>> buy, string mode, CancellationToken cancellationToken)
    {
        if (!await raceLimit.WaitAsync(0, cancellationToken))
        {
            logger.RaceLimitReached(mode, settings.MaxConcurrentRaces);

            return RaceErrors.Busy;
        }

        try
        {
            using var budget = TimeBudget.Start(settings.TimeoutSeconds, cancellationToken);
            var comicId = await WithStore(store => store.CreateComic(budget.Token));
            var started = time.GetTimestamp();
            var buyers = Enumerable.Range(0, settings.Customers)
                .Select(customer => Task.Run(() => WithStore(store => buy(store, comicId, customer, budget.Token))));
            var purchases = await Task.WhenAll(buyers);
            var duration = time.GetElapsedTime(started).TotalMilliseconds;
            var result = await WithStore(store => store.Summarize(comicId, purchases, duration, budget.Token));
            logger.RaceFinished(mode, comicId, result);

            return result;
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            logger.TimedOut(mode, settings.TimeoutSeconds);

            return RaceErrors.Busy;
        }
        finally
        {
            raceLimit.Release();
        }
    }

    private async Task<T> WithStore<T>(Func<ComicStore, Task<T>> work)
    {
        using var scope = scopes.CreateScope();

        return await work(scope.ServiceProvider.GetRequiredService<ComicStore>());
    }
}
