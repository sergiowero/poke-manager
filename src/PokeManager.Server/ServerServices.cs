using System.Collections.Concurrent;
using System.Net;
using System.Text.RegularExpressions;
using PokeManager.Core;
using System.Text.Json;
using PokeManager.Core.Azahar;
using PokeManager.Core.Localization;
using PokeManager.Core.Saves;

namespace PokeManager.Server;

public sealed class ServerOptions
{
    public int Port { get; init; } = 5177;
    /// <summary>
    /// Language forced at startup (the CLI's explicit <c>--lang</c>). Null keeps the language saved by the web selector,
    /// or Spanish when there is none.
    /// </summary>
    public string? Language { get; init; }
    /// <summary>Azahar user directory override; when null the install is auto-detected on each request.</summary>
    public string? AzaharUserDir { get; init; }
    public string? AzaharExecutable { get; init; }
    public AppPaths Paths { get; init; } = new();
    /// <summary>Folder with the built web UI (index.html). Null or missing means API only.</summary>
    public string? WebRoot { get; init; }
    /// <summary>Lets tests replace sprite downloads.</summary>
    public HttpMessageHandler? SpriteHttpHandler { get; init; }
    /// <summary>Lets tests decide whether Azahar counts as running; null looks for its process.</summary>
    public Func<bool>? AzaharRunning { get; init; }
}

/// <summary>An error about a missing resource: the API answers 404.</summary>
public sealed class NotFoundException(string key, params object?[] args)
    : LocalizedException(key, Texts.DefaultLanguage, args);

/// <summary>A request with a value the API does not accept: the API answers 400.</summary>
public sealed class InvalidRequestException(string key, params object?[] args)
    : LocalizedException(key, Texts.DefaultLanguage, args);

/// <summary>
/// The language of the whole server (API messages and game names), chosen from the web selector and kept in
/// <c>settings.json</c> inside the data folder so it survives restarts.
/// </summary>
public sealed class LanguageSettings
{
    private readonly string _file;
    private readonly Lock _sync = new();
    private string _active;

    public LanguageSettings(ServerOptions options)
    {
        _file = Path.Combine(options.Paths.DataDir, "settings.json");
        if (options.Language is { } forced)
        {
            _active = Texts.Normalize(forced);
            Save();
        }
        else
        {
            _active = Load();
        }
    }

    public string Active
    {
        get
        {
            lock (_sync)
                return _active;
        }
    }

    /// <summary>Changes and saves the language. Anything other than "es" or "en" is rejected.</summary>
    public string Set(string? language)
    {
        var value = language?.Trim();
        if (string.IsNullOrEmpty(value) || !Texts.IsSupported(value))
            throw new InvalidRequestException("language.unsupported", language ?? "");
        lock (_sync)
        {
            _active = Texts.Normalize(value);
            Save();
            return _active;
        }
    }

    private string Load()
    {
        try
        {
            if (File.Exists(_file))
            {
                using var document = JsonDocument.Parse(File.ReadAllText(_file));
                if (document.RootElement.TryGetProperty("language", out var value) && value.GetString() is { } text)
                    return Texts.Normalize(text);
            }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException)
        {
            // A damaged settings file falls back to the default language.
        }
        return Texts.DefaultLanguage;
    }

    private void Save()
    {
        try
        {
            var temp = _file + ".tmp";
            File.WriteAllText(temp, JsonSerializer.Serialize(new { language = _active }));
            File.Move(temp, _file, overwrite: true);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // The language still applies for this run even if it cannot be remembered.
        }
    }
}

/// <summary>Locates Azahar using the configured overrides.</summary>
public sealed class AzaharLocator(ServerOptions options)
{
    public AzaharInstall? Locate() => AzaharInstall.Locate(options.AzaharUserDir, options.AzaharExecutable);

    public AzaharInstall Require() =>
        Locate() ?? throw new SaveSessionException("server.azaharNotFound");

    /// <summary>True while the emulator runs, when writing or restoring a save is unsafe.</summary>
    public bool IsRunning() => options.AzaharRunning?.Invoke() ?? AzaharInstall.IsRunning();
}

/// <summary>Opened saves, one per game. The session id is the game id.</summary>
public sealed class SessionStore(AzaharLocator locator, LanguageSettings language)
{
    private readonly ConcurrentDictionary<string, SaveSession> _sessions = new(StringComparer.OrdinalIgnoreCase);

    public SaveSession? Find(string id) => _sessions.GetValueOrDefault(id);

    public SaveSession Open(string gameId, bool reload)
    {
        if (!reload && _sessions.TryGetValue(gameId, out var existing))
            return existing;

        var game = SaveDiscovery.FindGames(locator.Require(), language.Active)
            .FirstOrDefault(g => g.Id.Equals(gameId, StringComparison.OrdinalIgnoreCase))
            ?? throw new SaveSessionException("server.gameIdNotFound", gameId);
        var session = SaveSession.Open(game, language.Active);
        _sessions[game.Id] = session;
        return session;
    }

    public void Close(string id) => _sessions.TryRemove(id, out _);

    /// <summary>Gives every open session the new language; their saves and unsaved changes stay as they are.</summary>
    public void SetLanguage(string value)
    {
        foreach (var session in _sessions.Values)
            session.SetLanguage(value);
    }
}

/// <summary>Downloads Pokémon and item images once and serves them from disk afterwards.</summary>
public sealed partial class SpriteCache(ServerOptions options)
{
    private readonly HttpClient _http = new(options.SpriteHttpHandler ?? new HttpClientHandler())
    {
        Timeout = TimeSpan.FromSeconds(15),
    };
    private readonly ConcurrentDictionary<string, DateTime> _misses = new();
    private readonly ConcurrentDictionary<string, SemaphoreSlim> _locks = new();

    [GeneratedRegex("^[a-z0-9-]+(/[a-z0-9-]+)?$")]
    private static partial Regex KeyPattern();

    /// <summary>
    /// Returns the cached file for a sprite, downloading it when missing. Null when it is not available.
    /// Kinds: "pokemon" (Gen 5 pixel sprite), "pokemon-hd" (Pokémon HOME render, or the Gen 5 sprite when HOME has
    /// no such image) and "items".
    /// </summary>
    public async Task<string?> GetAsync(string kind, string key, CancellationToken cancel)
    {
        if (key.EndsWith(".png", StringComparison.OrdinalIgnoreCase))
            key = key[..^4];
        if (kind is not ("pokemon" or "pokemon-hd" or "items") || !KeyPattern().IsMatch(key) || key == "unknown")
            return null;

        var file = Path.Combine(options.Paths.SpritesDir, kind, key.Replace('/', Path.DirectorySeparatorChar) + ".png");
        if (File.Exists(file))
            return file;

        var cacheKey = $"{kind}/{key}";
        if (_misses.TryGetValue(cacheKey, out var missedAt) && DateTime.UtcNow - missedAt < TimeSpan.FromMinutes(10))
            return null;

        var gate = _locks.GetOrAdd(cacheKey, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(cancel);
        try
        {
            if (File.Exists(file))
                return file;
            var (bytes, status) = kind == "items"
                ? await DownloadAsync(SpriteSources.ItemUrl(key), cancel)
                : await DownloadPokemonAsync(key, hd: kind == "pokemon-hd", cancel);
            if (bytes is null)
            {
                _misses[cacheKey] = DateTime.UtcNow;
                return null;
            }
            Directory.CreateDirectory(Path.GetDirectoryName(file)!);
            var temp = file + ".tmp";
            await File.WriteAllBytesAsync(temp, bytes, cancel);
            File.Move(temp, file, overwrite: true);
            return file;
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or IOException)
        {
            _misses[cacheKey] = DateTime.UtcNow;
            return null;
        }
        finally
        {
            gate.Release();
        }
    }

    /// <summary>
    /// A Pokémon sprite: with <paramref name="hd"/> the HOME render first, then the Gen 5 sprite of the same key, then
    /// the Gen 5 sprite of the species. Only a definitive 404 moves on to the next source; a 429/5xx says nothing
    /// about the image, so it must not be cached as another one.
    /// </summary>
    private async Task<(byte[]? Bytes, HttpStatusCode Status)> DownloadPokemonAsync(string key, bool hd, CancellationToken cancel)
    {
        if (hd)
        {
            var home = await DownloadAsync(SpriteSources.PokemonUrl(key, hd: true), cancel);
            if (home.Bytes is not null || home.Status != HttpStatusCode.NotFound)
                return home;
        }
        var result = await DownloadAsync(SpriteSources.PokemonUrl(key), cancel);
        if (result.Bytes is null && result.Status == HttpStatusCode.NotFound && SpriteSources.BaseSpeciesKey(key) is { } baseKey)
            result = await DownloadAsync(SpriteSources.PokemonUrl(baseKey), cancel);
        return result;
    }

    private async Task<(byte[]? Bytes, HttpStatusCode Status)> DownloadAsync(string url, CancellationToken cancel)
    {
        using var response = await _http.GetAsync(url, cancel);
        return (response.IsSuccessStatusCode ? await response.Content.ReadAsByteArrayAsync(cancel) : null, response.StatusCode);
    }
}
