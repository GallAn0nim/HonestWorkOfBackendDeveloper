namespace HonestWork.Api.Features.Mazes;

public record GenerationStep(GenerationStepType Type, int Cell, Walls Side)
{
    public static GenerationStep Carve(int cell, Walls side)
    {
        return new(GenerationStepType.Carve, cell, side);
    }

    public static GenerationStep Open(int cell, Walls side)
    {
        return new(GenerationStepType.Open, cell, side);
    }

    public static GenerationStep Door(int cell, Walls side)
    {
        return new(GenerationStepType.Door, cell, side);
    }
}
