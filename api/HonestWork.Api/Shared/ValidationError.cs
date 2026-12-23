namespace HonestWork.Api.Shared;

public record ValidationError(string Field, string Message) : Error(ErrorKind.InvalidInput, Message);
