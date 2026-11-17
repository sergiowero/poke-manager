using PKHeX.Core;
using PokeManager.Cli;

namespace PokeManager.Tests;

/// <summary>The CLI writes to the process console, so these tests must not run in parallel with each other.</summary>
[Collection("console")]
public sealed class CliLocalizationTests : IDisposable
{
    private readonly FakeAzahar _azahar = new();

    public void Dispose() => _azahar.Dispose();

    private static async Task<(int Code, string Out, string Err)> Run(params string[] args)
    {
        var originalOut = Console.Out;
        var originalErr = Console.Error;
        using var output = new StringWriter();
        using var error = new StringWriter();
        Console.SetOut(output);
        Console.SetError(error);
        try
        {
            var code = await CliApp.RunAsync(args);
            return (code, output.ToString(), error.ToString());
        }
        finally
        {
            Console.SetOut(originalOut);
            Console.SetError(originalErr);
        }
    }

    private string[] WithAzahar(params string[] args) => [.. args, "--azahar-user", _azahar.UserDir, "--data", _azahar.Paths.DataDir];

    [Fact]
    public async Task Help_is_in_english_with_lang_en()
    {
        var (code, output, _) = await Run("help", "--lang", "en");

        Assert.Equal(0, code);
        Assert.Contains("Usage: poke-manager <command> [options]", output);
        Assert.Contains("--lang <es|en>", output);
        Assert.DoesNotContain("Uso:", output);
    }

    [Theory]
    [InlineData]
    [InlineData("--lang", "es")]
    [InlineData("--lang", "fr")]
    [InlineData("--lang=fr")]
    public async Task Help_is_in_spanish_without_lang_or_with_an_unsupported_one(params string[] extra)
    {
        var (_, output, _) = await Run(["help", .. extra]);

        Assert.Contains("Uso: poke-manager <comando> [opciones]", output);
        Assert.DoesNotContain("Usage:", output);
    }

    [Fact]
    public async Task Listing_games_is_in_english_with_lang_en_and_in_spanish_without_it()
    {
        _azahar.AddGame(GameVersion.US, trainer: "Ash");

        var english = await Run(WithAzahar("games", "--lang", "en"));
        var spanish = await Run(WithAzahar("games"));

        Assert.Equal(0, english.Code);
        Assert.Contains("Ultra Sun  [US, gen 7]", english.Out);
        Assert.Contains("trainer:    Ash", english.Out);
        Assert.Contains("saved:", english.Out);
        Assert.Contains("entrenador: Ash", spanish.Out);
        Assert.Contains("guardado:", spanish.Out);
    }

    [Fact]
    public async Task Backing_up_a_game_is_reported_in_the_cli_language()
    {
        _azahar.AddGame(GameVersion.US, trainer: "Ash");

        var empty = await Run(WithAzahar("backup", "list", "--lang", "en"));
        var created = await Run(WithAzahar("backup", "create", "--lang", "en"));
        var listed = await Run(WithAzahar("backup", "list", "--lang", "en"));
        var spanish = await Run(WithAzahar("backup", "create"));

        Assert.Contains("There are no backups.", empty.Out);
        Assert.StartsWith("Backup created:", created.Out);
        Assert.DoesNotContain("There are no backups.", listed.Out);
        Assert.StartsWith("Backup creado:", spanish.Out);
    }

    [Fact]
    public async Task A_failing_command_reports_its_error_in_the_cli_language()
    {
        var english = await Run(WithAzahar("backup", "restore", "nope", "--lang", "en"));
        var spanish = await Run(WithAzahar("backup", "restore", "nope"));

        Assert.Equal(1, english.Code);
        Assert.Equal("Error: Backup 'nope' does not exist.", english.Err.Trim());
        Assert.Equal("Error: No existe el backup 'nope'.", spanish.Err.Trim());
    }

    [Fact]
    public async Task A_usage_error_and_a_missing_game_are_reported_in_the_cli_language()
    {
        var unknown = await Run("frobnicate", "--lang", "en");
        var missing = await Run(WithAzahar("backup", "--lang", "en"));
        var noGame = await Run(WithAzahar("backup", "create", "Nope", "--lang", "en"));

        Assert.Equal(2, unknown.Code);
        Assert.Contains("Error: Unknown command: 'frobnicate'.", unknown.Err);
        Assert.Contains("Run `poke-manager help` for help.", unknown.Err);
        Assert.Contains("Missing the backup action", missing.Err);
        Assert.Contains("No game matches 'Nope'.", noGame.Err);
    }

    [Fact]
    public async Task An_unsupported_cli_language_uses_spanish()
    {
        var (code, _, error) = await Run("frobnicate", "--lang", "fr");

        Assert.Equal(2, code);
        Assert.Contains("Comando desconocido: 'frobnicate'.", error);
        Assert.Contains("Ejecuta `poke-manager help` para ver la ayuda.", error);
    }

    [Fact]
    public void The_cli_language_comes_from_the_lang_option_and_is_spanish_by_default()
    {
        Assert.Equal("en", CliApp.DetectLanguage(["games", "--lang", "en"], out var explicitEn));
        Assert.True(explicitEn);
        Assert.Equal("en", CliApp.DetectLanguage(["games", "--lang=EN"], out _));
        Assert.Equal("es", CliApp.DetectLanguage(["games", "--lang", "fr"], out var explicitFr));
        Assert.True(explicitFr);
        Assert.Equal("es", CliApp.DetectLanguage(["games"], out var implicitLanguage));
        Assert.False(implicitLanguage);
        Assert.Equal("es", CliApp.DetectLanguage(["games", "--lang"], out _));
    }

    [Fact]
    public void Dev_mode_errors_read_in_the_cli_language()
    {
        var outside = Path.Combine(Path.GetTempPath(), "poke-manager-no-web-" + Guid.NewGuid().ToString("N"));
        var error = Assert.Throws<PokeManager.Core.Dev.DevUiException>(() => PokeManager.Core.Dev.DevUiLauncher.FindWebFolder(outside));

        Assert.Contains("repositorio", error.Message);
        Assert.Contains("repository", error.Localize("en"));
        Assert.Contains("--dev", error.Localize("en"));
    }
}
