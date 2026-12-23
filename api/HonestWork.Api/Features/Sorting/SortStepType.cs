using System.Text.Json.Serialization;

namespace HonestWork.Api.Features.Sorting;

[JsonConverter(typeof(JsonStringEnumConverter<SortStepType>))]
public enum SortStepType
{
    [JsonStringEnumMemberName("compare")]
    Compare,

    [JsonStringEnumMemberName("write")]
    Write,

    [JsonStringEnumMemberName("remove")]
    Remove,
}
