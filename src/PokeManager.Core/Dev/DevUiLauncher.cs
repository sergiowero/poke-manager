using System.ComponentModel;
using System.Diagnostics;

namespace PokeManager.Core.Dev;

public sealed class DevUiException(string message) : Exception(message);

/// <summary>Starts the Vite dev server for <c>poke-manager serve --dev</c>.</summary>
public static class DevUiLauncher
{
    public const int VitePort = 5173;
    public const string ApiPortVariable = "POKE_MANAGER_API_PORT";

    /// <summary>Where the browser is opened in development mode.</summary>
    public static string Url => $"http://localhost:{VitePort}";

    /// <summary>The repository's <c>web</c> folder, found by walking up from <paramref name="startDirectory"/>.</summary>
    public static string FindWebFolder(string startDirectory)
    {
        for (var dir = new DirectoryInfo(startDirectory); dir is not null; dir = dir.Parent)
        {
            var web = Path.Combine(dir.FullName, "web");
            if (File.Exists(Path.Combine(web, "package.json")))
                return web;
        }
        throw new DevUiException("--dev solo funciona ejecutando poke-manager desde el repositorio (no se encontró la carpeta web).");
    }

    public static ProcessStartInfo CreateViteStartInfo(string webFolder, int apiPort)
    {
        var start = new ProcessStartInfo("bun") { WorkingDirectory = webFolder };
        foreach (var argument in new[] { "run", "dev", "--", "--port", VitePort.ToString(), "--strictPort" })
            start.ArgumentList.Add(argument);
        start.Environment[ApiPortVariable] = apiPort.ToString();
        return start;
    }

    /// <summary>Starts the process sharing this console; its output appears alongside ours.</summary>
    public static DevUiProcess Launch(ProcessStartInfo start)
    {
        var process = new Process { StartInfo = start, EnableRaisingEvents = true };
        var exited = new TaskCompletionSource<int>(TaskCreationOptions.RunContinuationsAsynchronously);
        process.Exited += (_, _) => exited.TrySetResult(process.ExitCode);
        try
        {
            process.Start();
        }
        catch (Exception e) when (e is Win32Exception or InvalidOperationException or FileNotFoundException)
        {
            process.Dispose();
            throw new DevUiException("No se pudo lanzar bun para el servidor de desarrollo. Instala bun (https://bun.sh) y ejecuta `bun install` en la carpeta web.");
        }
        return new DevUiProcess(process, exited.Task);
    }
}

/// <summary>A running Vite server; disposing it stops the whole process tree.</summary>
public sealed class DevUiProcess(Process process, Task<int> exited) : IDisposable
{
    /// <summary>Completes with the exit code when the process ends.</summary>
    public Task<int> Exited { get; } = exited;

    public bool HasExited => _disposed || process.HasExited;

    private bool _disposed;

    public void Dispose()
    {
        if (_disposed)
            return;
        try
        {
            process.Kill(entireProcessTree: true);
            process.WaitForExit(5000);
        }
        catch (Exception e) when (e is InvalidOperationException or Win32Exception)
        {
            // Already gone.
        }
        _disposed = true;
        process.Dispose();
    }
}
