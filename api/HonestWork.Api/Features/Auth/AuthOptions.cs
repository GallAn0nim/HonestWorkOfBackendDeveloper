using System.ComponentModel.DataAnnotations;

namespace HonestWork.Api.Features.Auth;

public class AuthOptions
{
    public const string Section = "Auth";

    [Range(1, int.MaxValue)]
    public int SuggestionCount { get; init; }
}
