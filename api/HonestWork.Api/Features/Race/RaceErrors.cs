using HonestWork.Api.Shared;

namespace HonestWork.Api.Features.Race;

public static class RaceErrors
{
    public static readonly ValidationError Busy = new("race", "Too many races are running. Try again in a moment.");
}
