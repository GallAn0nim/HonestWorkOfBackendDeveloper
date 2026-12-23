namespace HonestWork.Api.Features.Quotes;

public static class QuotesFeature
{
    public static IServiceCollection AddQuotes(this IServiceCollection services)
    {
        return services.AddScoped<QuoteService>();
    }
}
