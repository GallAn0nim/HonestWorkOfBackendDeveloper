using System.Collections.Concurrent;
using System.Diagnostics;
using System.Threading.Channels;
using HonestWork.Api.Shared;
using Microsoft.Extensions.Options;

namespace HonestWork.Api.Features.Race;

public class RaceQueueService(IOptions<RaceOptions> options, IServiceScopeFactory scopes, TimeProvider time, ILogger<RaceQueueService> logger)
{
    private const string QueueMode = "queue";

    private readonly RaceOptions settings = options.Value;
    private readonly ConcurrentDictionary<Guid, PendingQueue> queues = new();

    public async Task<Result<QueuedRace>> Enqueue(CancellationToken cancellationToken)
    {
        RemoveStaleQueues();

        if (queues.Count >= settings.MaxPendingQueues)
        {
            logger.QueueLimitReached(queues.Count);

            return RaceErrors.Busy;
        }

        using var scope = scopes.CreateScope();
        var comicId = await scope.ServiceProvider.GetRequiredService<ComicStore>().CreateComic(cancellationToken);
        Activity.Current?.SetTag(RaceTracing.RunIdTag, comicId);
        var requests = Channel.CreateUnbounded<QueuedOrder>();
        var arrivals = Enumerable.Range(0, settings.Customers)
            .Select(customer => Task.Run(() => Arrive(requests.Writer, comicId, customer, cancellationToken)));
        await Task.WhenAll(arrivals);
        requests.Writer.Complete();
        queues[comicId] = new PendingQueue(requests.Reader, time.GetMonotonicMilliseconds());
        logger.OrdersQueued(requests.Reader.Count, comicId);

        return new QueuedRace(comicId, requests.Reader.Count);
    }

    public async Task<Result<RaceResult>> Process(Guid runId, CancellationToken cancellationToken)
    {
        if (!queues.TryRemove(runId, out var queue))
        {
            logger.RunMissing(runId);

            return new Error(ErrorKind.NotFound, "This queue was already processed or has expired. Race again.");
        }

        logger.WorkerStarted(runId, time.GetMonotonicMilliseconds() - queue.CreatedAt);
        Activity.Current?.SetTag(RaceTracing.RunIdTag, runId);
        var request = Activity.Current?.Context;
        using var budget = TimeBudget.Start(settings.TimeoutSeconds, cancellationToken);
        using var scope = scopes.CreateScope();
        var store = scope.ServiceProvider.GetRequiredService<ComicStore>();
        var started = time.GetTimestamp();
        var purchases = new bool[settings.Customers];

        try
        {
            await foreach (var order in queue.Requests.ReadAllAsync(budget.Token))
            {
                purchases[order.Customer] = await Fulfil(store, runId, order, request, budget.Token);
            }

            var duration = time.GetElapsedTime(started).TotalMilliseconds;
            var result = await store.Summarize(runId, purchases, duration, budget.Token);
            logger.RaceFinished(QueueMode, runId, result);

            return result;
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            logger.TimedOut(QueueMode, settings.TimeoutSeconds);

            return RaceErrors.Busy;
        }
    }

    private async Task Arrive(ChannelWriter<QueuedOrder> requests, Guid runId, int customer, CancellationToken cancellationToken)
    {
        KeyValuePair<string, object?>[] tags =
        [
            new(RaceTracing.RunIdTag, runId),
            new(RaceTracing.CustomerTag, customer),
        ];
        using var span = RaceTracing.Source.StartActivity(ActivityKind.Producer, tags: tags, name: RaceTracing.Enqueue);
        await requests.WriteAsync(new QueuedOrder(customer, span?.Context ?? default, time.GetTimestamp()), cancellationToken);
    }

    private async Task<bool> Fulfil(ComicStore store, Guid runId, QueuedOrder order, ActivityContext? request, CancellationToken cancellationToken)
    {
        KeyValuePair<string, object?>[] tags =
        [
            new(RaceTracing.RunIdTag, runId),
            new(RaceTracing.CustomerTag, order.Customer),
            new(RaceTracing.QueueWaitTag, time.GetElapsedTime(order.EnqueuedAt).TotalMilliseconds),
        ];
        ActivityLink[] links = request is { } context ? [new ActivityLink(context)] : [];
        using var work = RaceTracing.Source.StartActivity(ActivityKind.Consumer, order.Trace, tags, links, name: RaceTracing.Work);

        try
        {
            var stock = await Traced(RaceTracing.ReadStock, runId, () => store.ReadStock(runId, cancellationToken));
            var bought = stock > 0 && await Traced(RaceTracing.Buy, runId, () => store.BuyIfInStock(runId, order.Customer, stock, cancellationToken));
            work?.SetTag(RaceTracing.OutcomeTag, bought ? RaceTracing.Purchased : RaceTracing.OutOfStock);

            if (bought)
            {
                logger.OrderPurchased(order.Customer, runId);

                return true;
            }

            logger.OrderRejected(order.Customer, runId);

            return false;
        }
        catch (Exception exception)
        {
            work?.SetStatus(ActivityStatusCode.Error, exception.GetType().Name);
            throw;
        }
    }

    private static async Task<T> Traced<T>(string name, Guid runId, Func<Task<T>> operation)
    {
        using var span = RaceTracing.Source.StartActivity(ActivityKind.Client, tags: [new(RaceTracing.RunIdTag, runId)], name: name);

        try
        {
            return await operation();
        }
        catch (Exception exception)
        {
            span?.SetStatus(ActivityStatusCode.Error, exception.GetType().Name);
            throw;
        }
    }

    private void RemoveStaleQueues()
    {
        var staleSince = time.GetMonotonicMilliseconds() - settings.PendingQueueSeconds * 1000L;
        var dropped = 0;

        foreach (var entry in queues)
        {
            if (entry.Value.CreatedAt < staleSince && queues.TryRemove(entry.Key, out _))
            {
                dropped++;
            }
        }

        if (dropped > 0)
        {
            logger.StaleQueuesDropped(dropped);
        }
    }

    private record PendingQueue(ChannelReader<QueuedOrder> Requests, long CreatedAt);

    private record QueuedOrder(int Customer, ActivityContext Trace, long EnqueuedAt);
}
