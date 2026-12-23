using System.Text.Json.Serialization;

namespace HonestWork.Api.Features.Cache;

[JsonConverter(typeof(JsonStringEnumConverter<CacheStatus>))]
public enum CacheStatus
{
    [JsonStringEnumMemberName("disabled")]
    Disabled,

    [JsonStringEnumMemberName("miss")]
    Miss,

    [JsonStringEnumMemberName("hit")]
    Hit,
}
