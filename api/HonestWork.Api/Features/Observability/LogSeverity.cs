using System.Text.Json.Serialization;

namespace HonestWork.Api.Features.Observability;

[JsonConverter(typeof(JsonStringEnumConverter<LogSeverity>))]
public enum LogSeverity
{
    [JsonStringEnumMemberName("INFO")]
    Info,

    [JsonStringEnumMemberName("WARN")]
    Warning,

    [JsonStringEnumMemberName("ERROR")]
    Error,
}
