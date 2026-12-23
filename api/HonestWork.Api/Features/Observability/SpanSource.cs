using System.Text.Json.Serialization;

namespace HonestWork.Api.Features.Observability;

[JsonConverter(typeof(JsonStringEnumConverter<SpanSource>))]
public enum SpanSource
{
    [JsonStringEnumMemberName("API")]
    Api,

    [JsonStringEnumMemberName("QUEUE")]
    Queue,

    [JsonStringEnumMemberName("WORKER")]
    Worker,

    [JsonStringEnumMemberName("DB")]
    Database,
}
