using Microsoft.EntityFrameworkCore;

namespace HonestWork.Api.Data;

public static class DatabaseRegistration
{
    private const string ConnectionStringName = "HonestWork";

    public static IServiceCollection AddDatabase(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString(ConnectionStringName)
            ?? throw new InvalidOperationException("Set ConnectionStrings:HonestWork in user secrets or the ConnectionStrings__HonestWork environment variable.");

        services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database");

        return services.AddDbContext<HonestWorkDbContext>(options => options.UseNpgsql(connectionString));
    }

    public static void MigrateDatabase(this IServiceProvider services)
    {
        using var scope = services.CreateScope();
        scope.ServiceProvider.GetRequiredService<HonestWorkDbContext>().Database.Migrate();
    }
}
