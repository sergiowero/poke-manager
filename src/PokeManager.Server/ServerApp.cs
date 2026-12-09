using System.Net;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.Extensions.FileProviders;
using PokeManager.Core.Backups;
using PokeManager.Core.Localization;
using PokeManager.Core.Saves;

namespace PokeManager.Server;

public static class ServerApp
{
    /// <summary>Builds the local web server: JSON API under /api, the MCP endpoint at /mcp and the web UI when it has been built.</summary>
    public static WebApplication Build(ServerOptions options)
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.Logging.SetMinimumLevel(LogLevel.Warning);
        builder.WebHost.ConfigureKestrel(k => k.Listen(IPAddress.Loopback, options.Port));

        builder.Services.AddSingleton(options);
        builder.Services.AddSingleton(options.Paths);
        builder.Services.AddSingleton<LanguageSettings>();
        builder.Services.AddSingleton<EmulatorLocator>();
        builder.Services.AddSingleton<SessionStore>();
        builder.Services.AddSingleton<SpriteCache>();
        builder.Services.AddSingleton<BackupService>();
        McpEndpoint.AddServices(builder.Services);

        var app = builder.Build();
        var language = app.Services.GetRequiredService<LanguageSettings>();

        app.UseExceptionHandler(handler => handler.Run(async context =>
        {
            var error = context.Features.Get<IExceptionHandlerFeature>()?.Error;
            var active = language.Active;
            var (status, message) = error switch
            {
                NotFoundException notFound => (StatusCodes.Status404NotFound, notFound.Localize(active)),
                LocalizedException localized => (StatusCodes.Status400BadRequest, localized.Localize(active)),
                BadHttpRequestException bad => (bad.StatusCode, Texts.Get("server.badRequest", active)),
                _ => (StatusCodes.Status500InternalServerError, error?.Message ?? Texts.Get("server.unexpected", active)),
            };
            context.Response.StatusCode = status;
            await context.Response.WriteAsJsonAsync(new ErrorResponse(message));
        }));

        // The server edits save files, so only pages it served itself may call it:
        // reject requests that arrive under another host name or from another origin.
        app.Use(async (context, next) =>
        {
            if (!IsLocalHost(context.Request.Host.Host) || !IsSameOrigin(context.Request))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                await context.Response.WriteAsJsonAsync(new ErrorResponse(Texts.Get("server.forbiddenOrigin", language.Active)));
                return;
            }
            await next();
        });

        Api.Map(app);
        McpEndpoint.Map(app);

        if (options.WebRoot is { } webRoot && File.Exists(Path.Combine(webRoot, "index.html")))
        {
            var files = new PhysicalFileProvider(Path.GetFullPath(webRoot));
            app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = files });
            app.UseStaticFiles(new StaticFileOptions { FileProvider = files });
            app.MapFallback(async context =>
            {
                if (context.Request.Path.StartsWithSegments("/api"))
                {
                    context.Response.StatusCode = StatusCodes.Status404NotFound;
                    await context.Response.WriteAsJsonAsync(new ErrorResponse(Texts.Get("server.unknownRoute", language.Active)));
                    return;
                }
                context.Response.ContentType = "text/html; charset=utf-8";
                await context.Response.SendFileAsync(files.GetFileInfo("index.html"));
            });
        }
        else
        {
            app.MapGet("/", () => Results.Text(Texts.Get("server.noWeb", language.Active), "text/plain; charset=utf-8"));
        }

        return app;
    }

    private static bool IsLocalHost(string host) =>
        host is "localhost" or "127.0.0.1" or "[::1]" or "::1";

    private static bool IsSameOrigin(HttpRequest request)
    {
        var origin = request.Headers.Origin.ToString();
        if (string.IsNullOrEmpty(origin))
            return true; // same-origin navigations and non-browser clients send no Origin
        return Uri.TryCreate(origin, UriKind.Absolute, out var uri)
            && IsLocalHost(uri.Host)
            && uri.Port == (request.Host.Port ?? (request.IsHttps ? 443 : 80));
    }
}

public sealed record ErrorResponse(string Error);
