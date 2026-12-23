using System.Text.Json.Serialization;

namespace HonestWork.Api.Features.Mazes;

[JsonConverter(typeof(JsonStringEnumConverter<MazeStepType>))]
public enum MazeStepType
{
    [JsonStringEnumMemberName("visit")]
    Visit,

    [JsonStringEnumMemberName("path")]
    Path,
}
