using System.Collections.Concurrent;
using System.Text.RegularExpressions;
using PokeManager.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Saves;

namespace PokeManager.Server;

public sealed class ServerOptions
{
    public int Port { get; init; } = 5177;
    public string Language { get; init; } = GameStringsProvider.DefaultLanguage;
    /// <summary>Azahar user directory override; when null the install is auto-detected on each request.</summary>
    public string? AzaharUserDir { get; init; }
    public string? AzaharExecutable { get; init; }
    public AppPaths Paths { get; init; } = new();
    /// <summary>Folder with the built web UI (index.html). Null or missing means API only.</summary>
    public string? WebRoot { get; init; }
    /// <summary>Lets tests replace sprite downloads.</summary>
    public HttpMessageHandler? SpriteHttpHandler { get; init; }
}

/// <summary>Locates Azahar using the configured overrides.</summary>
public sealed class AzaharLocator(ServerOptions options)
{
    public AzaharInstall? Locate() => AzaharInstall.Locate(options.AzaharUserDir, options.AzaharExecutable);

    public AzaharInstall Require() =>
        Locate() ?? throw new SaveSessionException("No se encontró la carpeta de datos de Azahar en este equipo.");
}

/// <summary>Opened saves, one per game. The session id is the game id.</summary>
public sealed class SessionStore(AzaharLocator locator, ServerOptions options)
{
    private readonly ConcurrentDictionary<string, SaveSession> _sessions = new(StringComparer.OrdinalIgnoreCase);

    public SaveSession? Find(string id) => _sessions.GetValueOrDefault(id);

    public SaveSession Open(string gameId, bool reload)
    {
        if (!reload && _sessions.TryGetValue(gameId, out var existing))
            return existing;

        var game = SaveDiscovery.FindGames(locator.Require(), options.Language)
            .FirstOrDefault(g => g.Id.Equals(gameId, StringComparison.OrdinalIgnoreCase))
            ?? throw new SaveSessionException($"No se encontró ninguna partida con id '{gameId}'.");
        var session = SaveSession.Open(game, options.Language);
        _sessions[game.Id] = session;
        return session;
    }

    public void Close(string id) => _sessions.TryRemove(id, out _);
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

    /// <summary>Returns the cached file for a sprite, downloading it when missing. Null when it is not available.</summary>
    public async Task<string?> GetAsync(string kind, string key, CancellationToken cancel)
    {
        if (key.EndsWith(".png", StringComparison.OrdinalIgnoreCase))
            key = key[..^4];
        if (kind is not ("pokemon" or "items") || !KeyPattern().IsMatch(key) || key == "unknown")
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
            var url = kind == "pokemon" ? SpriteSources.PokemonUrl(key) : SpriteSources.ItemUrl(key);
            using var response = await _http.GetAsync(url, cancel);
            if (!response.IsSuccessStatusCode)
            {
                _misses[cacheKey] = DateTime.UtcNow;
                return null;
            }
            var bytes = await response.Content.ReadAsByteArrayAsync(cancel);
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
}
