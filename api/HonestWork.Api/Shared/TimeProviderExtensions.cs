namespace HonestWork.Api.Shared;

public static class TimeProviderExtensions
{
    public static long GetMonotonicMilliseconds(this TimeProvider time)
    {
        return (long)time.GetElapsedTime(0).TotalMilliseconds;
    }
}
