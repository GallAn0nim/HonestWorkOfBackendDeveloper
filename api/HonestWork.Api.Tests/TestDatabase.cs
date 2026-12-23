using HonestWork.Api.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Testcontainers.PostgreSql;

namespace HonestWork.Api.Tests;

public static class TestDatabase
{
    // The same version as the db service in docker-compose.yml.
    private const string Image = "postgres:17-alpine";

    private static readonly Lazy<Task<string>> Connection = new(Start);

    public static Task<string> ConnectionString => Connection.Value;

    // For a test that needs an empty database or locks its tables. The application creates it when it starts.
    public static async Task<string> NameEmptyDatabase()
    {
        return new NpgsqlConnectionStringBuilder(await ConnectionString) { Database = $"test_{Guid.NewGuid():N}" }.ConnectionString;
    }

    private static async Task<string> Start()
    {
        var container = new PostgreSqlBuilder(Image).Build();
        await container.StartAsync();
        var connectionString = container.GetConnectionString();
        await Migrate(connectionString);

        return connectionString;
    }

    // Test applications start in parallel, and EF Core cannot lock the migrations of an empty database.
    private static async Task Migrate(string connectionString)
    {
        var options = new DbContextOptionsBuilder<HonestWorkDbContext>().UseNpgsql(connectionString).Options;
        await using var database = new HonestWorkDbContext(options);
        await database.Database.MigrateAsync();
    }
}
