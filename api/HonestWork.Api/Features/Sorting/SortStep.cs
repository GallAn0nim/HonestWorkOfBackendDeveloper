namespace HonestWork.Api.Features.Sorting;

public record SortStep(SortStepType Type, int Index, int? OtherIndex = null, int? Value = null)
{
    public static SortStep Compare(int index, int otherIndex)
    {
        return new(SortStepType.Compare, index, OtherIndex: otherIndex);
    }

    public static SortStep Write(int index, int value)
    {
        return new(SortStepType.Write, index, Value: value);
    }

    public static SortStep Remove(int index)
    {
        return new(SortStepType.Remove, index);
    }
}
