namespace HonestWork.Api.Shared;

public static class TimeBudget
{
    public static CancellationTokenSource Start(int seconds, CancellationToken cancellationToken)
    {
        var budget = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        budget.CancelAfter(TimeSpan.FromSeconds(seconds));

        return budget;
    }
}
