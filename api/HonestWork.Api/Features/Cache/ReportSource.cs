using System.Text.Json.Serialization;

namespace HonestWork.Api.Features.Cache;

[JsonConverter(typeof(JsonStringEnumConverter<ReportSource>))]
public enum ReportSource
{
    [JsonStringEnumMemberName("postgresql")]
    PostgreSql,

    [JsonStringEnumMemberName("cache")]
    Cache,
}
