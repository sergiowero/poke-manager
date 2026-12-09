using Microsoft.Extensions.Hosting;
using PokeManager.Core.Dev;
using PokeManager.Server;

namespace PokeManager.Cli;

public sealed record ServeSettings(int Port, bool Dev, bool NoBrowser);

/// <summary><c>poke-manager serve</c>: the API plus, with --dev, a Vite session that lives and dies with it.</summary>
public static class ServeCommand
{
    /// <summary>How long a Vite exit may precede the host's own shutdown before it counts as a crash (Ctrl+C reaches both at once).</summary>
    public static readonly TimeSpan DefaultShutdownGrace = TimeSpan.FromSeconds(1);

    /// <summary>
    /// Whether a Vite exit is part of the host's own shutdown (Ctrl+C reaches both): the host is already stopping,
    /// or finishes stopping within <paramref name="grace"/>. A slow host shutdown must not turn Ctrl+C into a Vite failure.
    /// </summary>
    public static async Task<bool> ViteEndedWithTheHostAsync(Task shutdown, bool hostIsStopping, TimeSpan grace) =>
        hostIsStopping || await Task.WhenAny(shutdown, Task.Delay(grace)) == shutdown;

    /// <param name="webRoot">The compiled UI to serve; ignored in development, where Vite serves it.</param>
    /// <param name="launchVite">Starts Vite for the given API port (development only).</param>
    /// <param name="stop">Requests shutdown, like Ctrl+C.</param>
    /// <param name="shutdownGrace">See <see cref="ViteEndedWithTheHostAsync"/>; defaults to <see cref="DefaultShutdownGrace"/>.</param>
    /// <param name="onHostBuilt">Lets tests hook the host's lifetime, e.g. to make its shutdown slow.</param>
    public static async Task<int> RunAsync(
        ServeSettings settings,
        CliContext context,
        string? webRoot,
        Func<int, DevUiProcess> launchVite,
        Action<string> openBrowser,
        TextWriter output,
        TextWriter error,
        CancellationToken stop,
        TimeSpan? shutdownGrace = null,
        Action<IHostApplicationLifetime>? onHostBuilt = null)
    {
        DevUiProcess? vite = null;
        try
        {
            // Vite goes first: without bun or the web folder nothing is left running.
            if (settings.Dev)
                vite = launchVite(settings.Port);

            await using var app = ServerApp.Build(new ServerOptions
            {
                Port = settings.Port,
                Language = context.ExplicitLanguage ? context.Language : null,
                AzaharUserDir = context.AzaharUserDir,
                AzaharExecutable = context.AzaharExecutable,
                MelonDsConfigDir = context.MelonDsConfigDir,
                MelonDsExecutable = context.MelonDsExecutable,
                MelonDsSaveDirs = context.MelonDsSaveDirs,
                Paths = context.Paths,
                WebRoot = settings.Dev ? null : webRoot,
            });
            onHostBuilt?.Invoke(app.Lifetime);
            await app.StartAsync(CancellationToken.None);

            var url = settings.Dev ? DevUiLauncher.Url : $"http://localhost:{settings.Port}";
            output.WriteLine(settings.Dev
                ? context.T("cli.serve.runningDev", url, $"http://localhost:{settings.Port}")
                : context.T("cli.serve.running", url));
            if (!settings.Dev && webRoot is null)
                output.WriteLine(context.T("cli.serve.noWeb"));
            output.WriteLine(context.T("cli.serve.stop"));
            if (!settings.NoBrowser)
                openBrowser(url);

            var shutdown = app.WaitForShutdownAsync(stop);
            if (vite is null)
            {
                await shutdown;
                return 0;
            }

            var viteEnded = vite.Exited;
            if (await Task.WhenAny(shutdown, viteEnded) == shutdown)
                return 0;

            // Vite also ends on Ctrl+C: that is a normal stop, not a failure.
            if (await ViteEndedWithTheHostAsync(shutdown, app.Lifetime.ApplicationStopping.IsCancellationRequested, shutdownGrace ?? DefaultShutdownGrace))
            {
                await shutdown;
                return 0;
            }

            var exitCode = viteEnded.Result;
            error.WriteLine(context.T("cli.serve.viteEnded", exitCode));
            await app.StopAsync(CancellationToken.None);
            return exitCode == 0 ? 1 : exitCode;
        }
        catch (DevUiException e)
        {
            error.WriteLine(context.T("cli.error", e.Localize(context.Language)));
            return 1;
        }
        finally
        {
            vite?.Dispose();
        }
    }
}
