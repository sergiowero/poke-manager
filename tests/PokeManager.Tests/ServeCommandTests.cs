using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Net.Sockets;
using System.Text.Json;
using PokeManager.Cli;
using PokeManager.Core;
using PokeManager.Core.Dev;
using PokeManager.Server;

namespace PokeManager.Tests;

public sealed class ServeCommandTests : IDisposable
{
    private readonly string _root = Path.Combine(Path.GetTempPath(), "poke-manager-serve-" + Guid.NewGuid().ToString("N"));
    private readonly StringWriter _output = new();
    private readonly StringWriter _error = new();
    private readonly List<string> _browser = [];
    private readonly CancellationTokenSource _ctrlC = new();
    private readonly int _port = FreePort();

    public void Dispose()
    {
        _ctrlC.Dispose();
        if (Directory.Exists(_root))
            Directory.Delete(_root, recursive: true);
    }

    private CliContext Context() => new(new AppPaths(Path.Combine(_root, "app-data")), null, null, "es");

    private Task<int> Serve(bool dev, Func<int, DevUiProcess>? vite = null, bool noBrowser = false, string? webRoot = null) =>
        Task.Run(() => ServeCommand.RunAsync(
            new ServeSettings(_port, dev, noBrowser),
            Context(),
            webRoot,
            vite ?? (_ => throw new InvalidOperationException("Vite must not be launched")),
            _browser.Add,
            _output,
            _error,
            _ctrlC.Token));

    private string CompiledUi()
    {
        var web = Path.Combine(_root, "dist");
        Directory.CreateDirectory(web);
        File.WriteAllText(Path.Combine(web, "index.html"), "<html>poke-manager-ui</html>");
        return web;
    }

    private static DevUiProcess Shell(string script)
    {
        var start = new ProcessStartInfo("sh");
        start.ArgumentList.Add("-c");
        start.ArgumentList.Add(script);
        return DevUiLauncher.Launch(start);
    }

    [Fact]
    public async Task Serving_without_dev_serves_the_compiled_ui_and_opens_the_browser_on_the_api_port()
    {
        var run = Serve(dev: false, webRoot: CompiledUi());
        await WaitUntilAsync(() => IsListening(_port));

        using var http = new HttpClient();
        Assert.Contains("poke-manager-ui", await http.GetStringAsync($"http://localhost:{_port}/"));
        Assert.Equal([$"http://localhost:{_port}"], _browser);

        _ctrlC.Cancel();
        Assert.Equal(0, await run.WaitAsync(TimeSpan.FromSeconds(15)));
        Assert.False(IsListening(_port));
    }

    [Fact]
    public async Task No_browser_opens_nothing()
    {
        var run = Serve(dev: false, noBrowser: true, webRoot: CompiledUi());
        await WaitUntilAsync(() => IsListening(_port));

        _ctrlC.Cancel();
        await run.WaitAsync(TimeSpan.FromSeconds(15));

        Assert.Empty(_browser);
    }

    [Fact]
    public async Task Development_mode_gives_vite_the_api_port_and_opens_the_browser_on_vite()
    {
        if (OperatingSystem.IsWindows())
            return;
        var portFile = Path.Combine(_root, "api-port.txt");
        Directory.CreateDirectory(_root);
        int? apiPortSeenByLauncher = null;
        var run = Serve(dev: true, vite: apiPort =>
        {
            apiPortSeenByLauncher = apiPort;
            return Shell($"echo {apiPort} > '{portFile}'; sleep 60");
        });
        await WaitUntilAsync(() => IsListening(_port));

        Assert.Equal(_port, apiPortSeenByLauncher);
        Assert.Equal(["http://localhost:5173"], _browser);
        Assert.Contains("http://localhost:5173", _output.ToString());

        _ctrlC.Cancel();
        await run.WaitAsync(TimeSpan.FromSeconds(15));
    }

    [Fact]
    public async Task Ctrl_C_stops_the_api_and_kills_every_process_vite_started()
    {
        if (OperatingSystem.IsWindows())
            return;
        var pidFile = Path.Combine(_root, "child.pid");
        Directory.CreateDirectory(_root);
        var run = Serve(dev: true, vite: _ => Shell($"sleep 60 & echo $! > '{pidFile}'; wait"));
        await WaitUntilAsync(() => IsListening(_port) && File.Exists(pidFile) && File.ReadAllText(pidFile).Trim().Length > 0);
        var childPid = int.Parse(File.ReadAllText(pidFile).Trim());
        Assert.True(IsAlive(childPid));

        _ctrlC.Cancel();
        var exitCode = await run.WaitAsync(TimeSpan.FromSeconds(15));

        Assert.Equal(0, exitCode);
        Assert.Equal("", _error.ToString());
        Assert.False(IsListening(_port));
        await WaitUntilAsync(() => !IsAlive(childPid));
        Assert.False(IsAlive(childPid));
    }

    [Fact]
    public async Task When_vite_ends_by_itself_the_api_stops_and_the_exit_code_is_vites()
    {
        if (OperatingSystem.IsWindows())
            return;
        var run = Serve(dev: true, vite: _ => Shell("sleep 1; exit 3"));

        var exitCode = await run.WaitAsync(TimeSpan.FromSeconds(20));

        Assert.Equal(3, exitCode);
        Assert.Contains("Vite", _error.ToString());
        Assert.False(IsListening(_port));
    }

    [Fact]
    public async Task Ctrl_C_that_also_ends_vite_is_a_normal_stop_not_a_failure()
    {
        if (OperatingSystem.IsWindows())
            return;
        _ctrlC.Cancel(); // Ctrl+C is already pending when Vite, which received it too, has already exited
        var run = Serve(dev: true, vite: _ =>
        {
            var vite = Shell("exit 130");
            vite.Exited.Wait(TimeSpan.FromSeconds(10));
            return vite;
        });

        var exitCode = await run.WaitAsync(TimeSpan.FromSeconds(15));

        Assert.Equal(0, exitCode);
        Assert.Equal("", _error.ToString());
    }

    [Fact]
    public async Task Ctrl_C_that_reaches_vite_while_the_host_is_still_shutting_down_is_a_normal_stop()
    {
        if (OperatingSystem.IsWindows())
            return;
        Directory.CreateDirectory(_root);
        var viteMayExit = Path.Combine(_root, "vite-may-exit");
        var hostMayFinish = new ManualResetEventSlim();
        DevUiProcess? vite = null;
        var run = Task.Run(() => ServeCommand.RunAsync(
            new ServeSettings(_port, Dev: true, NoBrowser: true),
            Context(),
            webRoot: null,
            _ => vite = Shell($"while [ ! -f '{viteMayExit}' ]; do sleep 0.05; done; exit 130"),
            _browser.Add,
            _output,
            _error,
            _ctrlC.Token,
            shutdownGrace: TimeSpan.FromMilliseconds(50),
            onHostBuilt: lifetime => lifetime.ApplicationStopping.Register(() => hostMayFinish.Wait(TimeSpan.FromSeconds(20)))));
        await WaitUntilAsync(() => IsListening(_port));

        // Ctrl+C: the host starts stopping but its shutdown is held up; then Vite, which got Ctrl+C too, exits.
        _ = Task.Run(_ctrlC.Cancel);
        await WaitUntilAsync(() => vite is not null);
        File.WriteAllText(viteMayExit, "");
        await vite!.Exited.WaitAsync(TimeSpan.FromSeconds(10));
        await Task.Delay(TimeSpan.FromMilliseconds(500)); // far longer than the grace period
        hostMayFinish.Set();

        var exitCode = await run.WaitAsync(TimeSpan.FromSeconds(30));

        Assert.Equal(0, exitCode);
        Assert.Equal("", _error.ToString());
    }

    [Fact]
    public async Task A_vite_exit_while_the_host_is_still_shutting_down_slowly_is_a_normal_stop()
    {
        var hostStillStopping = new TaskCompletionSource().Task; // shutdown outlasts the grace period

        var normal = await ServeCommand.ViteEndedWithTheHostAsync(hostStillStopping, hostIsStopping: true, TimeSpan.FromMilliseconds(50));

        Assert.True(normal);
    }

    [Fact]
    public async Task A_vite_exit_with_no_stop_requested_and_the_host_still_running_is_a_crash()
    {
        var hostRunning = new TaskCompletionSource().Task;

        var normal = await ServeCommand.ViteEndedWithTheHostAsync(hostRunning, hostIsStopping: false, TimeSpan.FromMilliseconds(50));

        Assert.False(normal);
    }

    [Fact]
    public async Task A_vite_exit_just_before_the_host_finishes_stopping_is_a_normal_stop()
    {
        var normal = await ServeCommand.ViteEndedWithTheHostAsync(Task.CompletedTask, hostIsStopping: false, TimeSpan.FromSeconds(5));

        Assert.True(normal);
    }

    [Fact]
    public async Task A_missing_bun_fails_with_a_spanish_hint_and_leaves_no_api_running()
    {
        var run = Serve(dev: true, vite: _ => DevUiLauncher.Launch(new ProcessStartInfo("poke-manager-no-such-bun-" + Guid.NewGuid().ToString("N"))));

        var exitCode = await run.WaitAsync(TimeSpan.FromSeconds(15));

        Assert.NotEqual(0, exitCode);
        Assert.Contains("Instala bun", _error.ToString());
        Assert.Contains("bun install", _error.ToString());
        Assert.False(IsListening(_port));
        Assert.Empty(_browser);
    }

    [Fact]
    public async Task Development_mode_outside_the_repository_fails_before_starting_the_api()
    {
        var run = Serve(dev: true, vite: _ => DevUiLauncher.Launch(DevUiLauncher.CreateViteStartInfo(
            DevUiLauncher.FindWebFolder(Path.Combine(Path.GetTempPath(), "poke-manager-not-a-repo-" + Guid.NewGuid().ToString("N"))), _port)));

        var exitCode = await run.WaitAsync(TimeSpan.FromSeconds(15));

        Assert.NotEqual(0, exitCode);
        Assert.Contains("repositorio", _error.ToString());
        Assert.False(IsListening(_port));
    }

    /// <summary>Serves once with the given CLI language, runs <paramref name="act"/> against the live API and stops with Ctrl+C.</summary>
    private async Task<T> ServeOnce<T>(string language, bool explicitLanguage, Func<HttpClient, Task<T>> act)
    {
        using var ctrlC = new CancellationTokenSource();
        var context = new CliContext(new AppPaths(Path.Combine(_root, "app-data")), null, null, language, explicitLanguage);
        var run = Task.Run(() => ServeCommand.RunAsync(
            new ServeSettings(_port, Dev: false, NoBrowser: true),
            context,
            webRoot: null,
            _ => throw new InvalidOperationException("Vite must not be launched"),
            _browser.Add,
            new StringWriter(),
            new StringWriter(),
            ctrlC.Token));
        await WaitUntilAsync(() => IsListening(_port));
        try
        {
            using var http = new HttpClient { BaseAddress = new Uri($"http://localhost:{_port}") };
            return await act(http);
        }
        finally
        {
            ctrlC.Cancel();
            Assert.Equal(0, await run.WaitAsync(TimeSpan.FromSeconds(15)));
        }
    }

    private static async Task<string> ActiveLanguage(HttpClient http) =>
        (await http.GetFromJsonAsync<StatusDto>("/api/status", new JsonSerializerOptions(JsonSerializerDefaults.Web)))!.Language;

    [Fact]
    public async Task Restarting_serve_without_an_explicit_language_keeps_the_language_saved_from_the_web()
    {
        await ServeOnce("es", explicitLanguage: false, async http =>
        {
            Assert.Equal("es", await ActiveLanguage(http));
            (await http.PutAsJsonAsync("/api/language", new LanguageRequest("en"))).EnsureSuccessStatusCode();
            return 0;
        });

        // The CLI defaults to "es" when --lang is absent; that default must not overwrite the saved choice.
        var language = await ServeOnce("es", explicitLanguage: false, ActiveLanguage);

        Assert.Equal("en", language);
    }

    [Fact]
    public async Task Restarting_serve_with_an_explicit_language_overrides_the_saved_one_and_keeps_it()
    {
        await ServeOnce("es", explicitLanguage: false, async http =>
        {
            (await http.PutAsJsonAsync("/api/language", new LanguageRequest("en"))).EnsureSuccessStatusCode();
            return 0;
        });

        Assert.Equal("es", await ServeOnce("es", explicitLanguage: true, ActiveLanguage));
        Assert.Equal("es", await ServeOnce("es", explicitLanguage: false, ActiveLanguage));
    }

    private static int FreePort()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }

    private static bool IsListening(int port)
    {
        try
        {
            using var client = new TcpClient();
            client.Connect(IPAddress.Loopback, port);
            return true;
        }
        catch (SocketException)
        {
            return false;
        }
    }

    private static async Task WaitUntilAsync(Func<bool> condition)
    {
        var deadline = DateTime.UtcNow.AddSeconds(15);
        while (!condition() && DateTime.UtcNow < deadline)
            await Task.Delay(50);
    }

    private static bool IsAlive(int pid)
    {
        try
        {
            using var process = Process.GetProcessById(pid);
            return !process.HasExited;
        }
        catch (ArgumentException)
        {
            return false;
        }
    }
}
