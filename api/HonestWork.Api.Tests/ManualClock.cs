namespace HonestWork.Api.Tests;

public class ManualClock : TimeProvider
{
    private TimeSpan elapsed = TimeSpan.FromHours(1);

    public override long TimestampFrequency => TimeSpan.TicksPerSecond;

    public override long GetTimestamp()
    {
        return elapsed.Ticks;
    }

    public void Advance(TimeSpan duration)
    {
        elapsed += duration;
    }
}
