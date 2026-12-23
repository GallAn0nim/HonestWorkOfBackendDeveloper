using HonestWork.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace HonestWork.Api.Features.Quotes;

public class QuoteService(HonestWorkDbContext database)
{
    public Task<QuoteResponse?> Random(int? except, CancellationToken cancellationToken)
    {
        return database.Quotes
            .OrderBy(quote => quote.Id == except)
            .ThenBy(_ => EF.Functions.Random())
            .Select(quote => new QuoteResponse(quote.Id, quote.Text))
            .FirstOrDefaultAsync(cancellationToken);
    }
}
