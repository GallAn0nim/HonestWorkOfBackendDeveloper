using System.Text.Json.Serialization;

namespace HonestWork.Api.Features.Mazes;

[JsonConverter(typeof(JsonStringEnumConverter<GenerationStepType>))]
public enum GenerationStepType
{
    [JsonStringEnumMemberName("carve")]
    Carve,

    [JsonStringEnumMemberName("open")]
    Open,

    [JsonStringEnumMemberName("door")]
    Door,
}
