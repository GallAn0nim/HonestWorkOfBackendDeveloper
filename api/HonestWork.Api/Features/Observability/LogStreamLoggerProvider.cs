using System.Diagnostics;

namespace HonestWork.Api.Features.Observability;

public sealed class LogStreamLoggerProvider(LogStream stream) : ILoggerProvider
{
    public ILogger CreateLogger(string categoryName)
    {
        return new LogStreamLogger(stream, ModuleOf(categoryName));
    }

    public void Dispose()
    {
    }

    private static string ModuleOf(string category)
    {
        var parts = category.Split('.');
        var features = Array.IndexOf(parts, "Features");

        return features >= 0 && features + 1 < parts.Length ? parts[features + 1] : "API";
    }

    private static LogSeverity SeverityOf(LogLevel level)
    {
        return level switch
        {
            LogLevel.Warning => LogSeverity.Warning,
            LogLevel.Error or LogLevel.Critical => LogSeverity.Error,
            _ => LogSeverity.Info,
        };
    }

    private sealed class LogStreamLogger(LogStream stream, string module) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull
        {
            return null;
        }

        public bool IsEnabled(LogLevel logLevel)
        {
            return logLevel != LogLevel.None;
        }

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            if (!IsEnabled(logLevel))
            {
                return;
            }

            var text = formatter(state, null);
            var message = exception is null ? text : $"{text} ({exception.GetType().Name})";
            var activity = Activity.Current;
            stream.Write(SeverityOf(logLevel), module, message, activity?.TraceId.ToHexString(), activity?.SpanId.ToHexString());
        }
    }
}
