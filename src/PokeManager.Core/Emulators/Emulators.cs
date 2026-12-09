using PokeManager.Core.Azahar;
using PokeManager.Core.Localization;
using PokeManager.Core.MelonDs;

namespace PokeManager.Core.Emulators;

/// <summary>The emulators whose saves Poke Manager edits. The id is stored in each <see cref="GameEntry"/>.</summary>
public static class EmulatorIds
{
    public const string Azahar = "azahar";
    public const string MelonDs = "melonds";

    public static string DisplayName(string? id) => id switch
    {
        MelonDs => "melonDS",
        _ => "Azahar",
    };
}

/// <summary>One emulator found on this machine: where its saves are and whether it is running.</summary>
public interface IEmulatorBackend
{
    string Id { get; }

    string DisplayName => EmulatorIds.DisplayName(Id);

    IReadOnlyList<GameEntry> FindGames(string language);

    /// <summary>True while the emulator runs, when writing or restoring one of its saves is unsafe.</summary>
    bool IsRunning();
}

public sealed class AzaharBackend(AzaharInstall install, Func<bool>? running = null) : IEmulatorBackend
{
    public AzaharInstall Install => install;

    public string Id => EmulatorIds.Azahar;

    public IReadOnlyList<GameEntry> FindGames(string language) => SaveDiscovery.FindGames(install, language);

    public bool IsRunning() => running?.Invoke() ?? AzaharInstall.IsRunning();
}

public sealed class MelonDsBackend(MelonDsInstall install, Func<bool>? running = null) : IEmulatorBackend
{
    public MelonDsInstall Install => install;

    public string Id => EmulatorIds.MelonDs;

    public IReadOnlyList<GameEntry> FindGames(string language) => MelonDsSaveDiscovery.FindGames(install, language);

    public bool IsRunning() => running?.Invoke() ?? MelonDsInstall.IsRunning();
}

/// <summary>How to find each emulator; null values are auto-detected. The <c>Running</c> functions let tests fake the process checks.</summary>
public sealed record EmulatorOptions
{
    public string? AzaharUserDir { get; init; }
    public string? AzaharExecutable { get; init; }
    public Func<bool>? AzaharRunning { get; init; }

    /// <summary>melonDS's config folder (where <c>melonDS.toml</c> is). A folder that does not exist means no config.</summary>
    public string? MelonDsConfigDir { get; init; }
    public string? MelonDsExecutable { get; init; }
    /// <summary>Folders searched for <c>.sav</c> files besides those melonDS's config names.</summary>
    public IReadOnlyList<string> MelonDsSaveDirs { get; init; } = [];
    public Func<bool>? MelonDsRunning { get; init; }
}

/// <summary>All the emulators on this machine and their Pokémon saves. Every call looks again, so installs and saves can change while the app runs.</summary>
public sealed class EmulatorCatalog(EmulatorOptions options)
{
    public EmulatorOptions Options => options;

    public AzaharInstall? LocateAzahar() => AzaharInstall.Locate(options.AzaharUserDir, options.AzaharExecutable);

    public MelonDsInstall? LocateMelonDs() => MelonDsInstall.Locate(options.MelonDsConfigDir, options.MelonDsExecutable, options.MelonDsSaveDirs);

    public IReadOnlyList<IEmulatorBackend> Backends()
    {
        var result = new List<IEmulatorBackend>();
        if (LocateAzahar() is { } azahar)
            result.Add(new AzaharBackend(azahar, options.AzaharRunning));
        if (LocateMelonDs() is { } melon)
            result.Add(new MelonDsBackend(melon, options.MelonDsRunning));
        return result;
    }

    public IReadOnlyList<GameEntry> FindGames(string language = GameStringsProvider.DefaultLanguage) =>
        [.. Backends().SelectMany(b => b.FindGames(language))];

    /// <summary>A game by id, title id (or its end), version or name, as <see cref="SaveDiscovery.FindGame"/> matches them.</summary>
    public GameEntry? FindGame(string idOrName, string language = GameStringsProvider.DefaultLanguage) =>
        SaveDiscovery.Match(FindGames(language), idOrName);

    /// <summary>
    /// Whether the emulator of <paramref name="game"/> is running; with no game, whether any of them is.
    /// The check does not need the emulator's folders, so a running emulator is noticed even before it is configured.
    /// </summary>
    public bool IsRunning(GameEntry? game = null) => game?.Emulator switch
    {
        EmulatorIds.MelonDs => IsMelonDsRunning(),
        EmulatorIds.Azahar => IsAzaharRunning(),
        _ => IsAzaharRunning() || IsMelonDsRunning(),
    };

    public bool IsAzaharRunning() => options.AzaharRunning?.Invoke() ?? AzaharInstall.IsRunning();

    public bool IsMelonDsRunning() => options.MelonDsRunning?.Invoke() ?? MelonDsInstall.IsRunning();
}
