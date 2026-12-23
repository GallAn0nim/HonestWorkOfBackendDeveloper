using HonestWork.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace HonestWork.Api.Features.Race;

public class ComicStore(HonestWorkDbContext database, IOptions<RaceOptions> options)
{
    public const int CopiesForSale = 1;

    public async Task<Guid> CreateComic(CancellationToken cancellationToken)
    {
        var comicId = Guid.NewGuid();
        await database.Database.ExecuteSqlAsync(
            $"""DELETE FROM "RaceComics" WHERE "CreatedAt" < now() - make_interval(mins => {options.Value.ComicRetentionMinutes})""", cancellationToken);
        await database.Database.ExecuteSqlAsync($"""INSERT INTO "RaceComics" ("Id", "Stock") VALUES ({comicId}, {CopiesForSale})""", cancellationToken);

        return comicId;
    }

    public Task<int> ReadStock(Guid comicId, CancellationToken cancellationToken)
    {
        return database.Database.SqlQuery<int>($"""SELECT "Stock" AS "Value" FROM "RaceComics" WHERE "Id" = {comicId}""").SingleAsync(cancellationToken);
    }

    public async Task<bool> BuyIfInStock(Guid comicId, int customer, int stock, CancellationToken cancellationToken)
    {
        if (stock == 0)
        {
            return false;
        }

        await database.Database.ExecuteSqlAsync($"""UPDATE "RaceComics" SET "Stock" = {stock - 1} WHERE "Id" = {comicId}""", cancellationToken);
        await database.Database.ExecuteSqlAsync($"""INSERT INTO "RaceOrders" ("ComicId", "Customer") VALUES ({comicId}, {customer})""", cancellationToken);

        return true;
    }

    public async Task<bool> BuyAtomically(Guid comicId, int customer, CancellationToken cancellationToken)
    {
        var sold = await database.Database.ExecuteSqlAsync($"""
            WITH sold AS (
                UPDATE "RaceComics" SET "Stock" = "Stock" - 1
                WHERE "Id" = {comicId} AND "Stock" > 0
                RETURNING "Id"
            )
            INSERT INTO "RaceOrders" ("ComicId", "Customer")
            SELECT "Id", {customer} FROM sold
            """, cancellationToken);

        return sold == 1;
    }

    public async Task<RaceResult> Summarize(Guid comicId, bool[] purchases, double duration, CancellationToken cancellationToken)
    {
        var comic = await database.Database.SqlQuery<ComicState>($"""
            SELECT t."Stock", (SELECT COUNT(*)::int FROM "RaceOrders" o WHERE o."ComicId" = t."Id") AS "Orders"
            FROM "RaceComics" t
            WHERE t."Id" = {comicId}
            """).SingleAsync(cancellationToken);
        var success = purchases.Count(bought => bought);

        return new RaceResult(success, purchases.Length - success, comic.Orders, comic.Stock, duration, purchases);
    }
}
