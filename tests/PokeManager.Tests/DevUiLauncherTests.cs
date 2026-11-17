using System.Diagnostics;
using PokeManager.Core.Dev;

namespace PokeManager.Tests;

public sealed class DevUiLauncherTests : IDisposable
{
    private readonly string _root = Path.Combine(Path.GetTempPath(), "poke-manager-dev-" + Guid.NewGuid().ToString("N"));

    public void Dispose()
    {
        if (Directory.Exists(_root))
            Directory.Delete(_root, recursive: true);
    }

    private string MakeDir(params string[] parts)
    {
        var path = Path.Combine([_root, .. parts]);
        Directory.CreateDirectory(path);
        return path;
    }

    [Fact]
    public void Finds_the_web_folder_in_an_ancestor_of_the_executable_directory()
    {
        var web = MakeDir("repo", "web");
        File.WriteAllText(Path.Combine(web, "package.json"), "{}");
        var executableDir = MakeDir("repo", "src", "PokeManager.Cli", "bin", "Debug", "net10.0");

        Assert.Equal(web, DevUiLauncher.FindWebFolder(executableDir));
    }

    [Fact]
    public void Rejects_an_executable_outside_the_repository_explaining_that_dev_needs_it()
    {
        var executableDir = MakeDir("published", "app");

        var error = Assert.Throws<DevUiException>(() => DevUiLauncher.FindWebFolder(executableDir));

        Assert.Contains("--dev", error.Message);
        Assert.Contains("repositorio", error.Message);
    }

    [Fact]
    public void Prepares_vite_as_bun_run_dev_in_the_web_folder_pointing_at_the_api_port()
    {
        var web = MakeDir("repo", "web");

        var start = DevUiLauncher.CreateViteStartInfo(web, apiPort: 6000);

        Assert.Equal("bun", start.FileName);
        Assert.Equal(["run", "dev", "--", "--port", "5174", "--strictPort"], start.ArgumentList);
        Assert.Equal(web, start.WorkingDirectory);
        Assert.Equal("6000", start.Environment["POKE_MANAGER_API_PORT"]);
    }

    [Fact]
    public void The_development_url_is_the_vite_server()
    {
        Assert.Equal("http://localhost:5174", DevUiLauncher.Url);
    }

    [Fact]
    public void A_missing_bun_fails_with_a_message_to_install_it_and_run_bun_install()
    {
        var start = new ProcessStartInfo("poke-manager-no-such-bun-" + Guid.NewGuid().ToString("N"));

        var error = Assert.Throws<DevUiException>(() => DevUiLauncher.Launch(start));

        Assert.Contains("bun", error.Message);
        Assert.Contains("bun install", error.Message);
    }

    [Fact]
    public async Task Stopping_the_session_kills_vite_and_every_process_it_started()
    {
        if (OperatingSystem.IsWindows())
            return;
        var pidFile = Path.Combine(MakeDir("pids"), "child.pid");
        var start = new ProcessStartInfo("sh");
        start.ArgumentList.Add("-c");
        start.ArgumentList.Add($"sleep 60 & echo $! > '{pidFile}'; wait");

        var vite = DevUiLauncher.Launch(start);
        var childPid = await WaitForPidAsync(pidFile);
        Assert.True(IsAlive(childPid));

        vite.Dispose();

        Assert.True(vite.HasExited);
        await WaitUntilAsync(() => !IsAlive(childPid));
        Assert.False(IsAlive(childPid));
    }

    [Fact]
    public async Task When_vite_ends_by_itself_the_session_reports_its_exit_code()
    {
        if (OperatingSystem.IsWindows())
            return;
        var start = new ProcessStartInfo("sh");
        start.ArgumentList.Add("-c");
        start.ArgumentList.Add("exit 3");

        using var vite = DevUiLauncher.Launch(start);
        var exitCode = await vite.Exited.WaitAsync(TimeSpan.FromSeconds(10));

        Assert.Equal(3, exitCode);
    }

    private static async Task<int> WaitForPidAsync(string pidFile)
    {
        await WaitUntilAsync(() => File.Exists(pidFile) && int.TryParse(File.ReadAllText(pidFile).Trim(), out _));
        return int.Parse(File.ReadAllText(pidFile).Trim());
    }

    private static async Task WaitUntilAsync(Func<bool> condition)
    {
        var deadline = DateTime.UtcNow.AddSeconds(10);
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
