using Microsoft.AspNetCore.Mvc;

namespace HonestWork.Api.Shared;

public static class ErrorExtensions
{
    public static ActionResult ToProblem(this ControllerBase controller, Error error)
    {
        if (error is ValidationError invalid)
        {
            controller.ModelState.AddModelError(invalid.Field, invalid.Message);

            return controller.ValidationProblem(controller.ModelState);
        }

        return controller.Problem(error.Message, statusCode: StatusOf(error.Kind));
    }

    private static int StatusOf(ErrorKind kind)
    {
        return kind switch
        {
            ErrorKind.NotFound => StatusCodes.Status404NotFound,
            ErrorKind.LimitReached => StatusCodes.Status429TooManyRequests,
            _ => StatusCodes.Status400BadRequest,
        };
    }
}
