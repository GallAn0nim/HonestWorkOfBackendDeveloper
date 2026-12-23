using HonestWork.Api.Shared;

namespace HonestWork.Api.Features.Race;

public static class RaceErrors
{
    public static readonly Error Busy = new(ErrorKind.LimitReached, "Too many races are running. Try again in a moment.");
}
