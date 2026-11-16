using Microsoft.Extensions.Hosting;
using System.Diagnostics;
using PokeManager.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Backups;
using PokeManager.Core.Dev;
using PokeManager.Core.Saves;
using PokeManager.Core.Trade;
using PokeManager.Server;

namespace PokeManager.Cli;

public static class CliApp
{
    private static readonly HashSet<string> Flags = new(StringComparer.OrdinalIgnoreCase)
    {
        "no-browser", "dev", "force", "keep", "no-room", "help", "all",
    };

    private const string Help = """
        Poke Manager — editor de partidas de Pokémon para Azahar

        Uso: poke-manager <comando> [opciones]

          serve [--port 5177] [--no-browser] [--dev]
                                                    Abre el editor web en el navegador
                                                    (--dev: API + Vite con recarga en caliente, solo desde el repositorio)
          games                                     Lista las partidas de Pokémon detectadas
          doctor                                    Muestra las rutas de Azahar detectadas
          backup create [juego] [--label texto]     Crea un backup de la partida
          backup list [juego]                       Lista los backups
          backup restore <id> [--force]             Restaura un backup (guarda antes el estado actual)
          backup delete <id>                        Borra un backup
          backup prune [juego] [--keep 20]          Borra backups automáticos antiguos
          trade [juego] [--source main|empty|backup:<id>] [--rom ruta] [--port 24872]
                [--keep] [--no-room]                Lanza dos instancias de Azahar para intercambiar

        Opciones globales:
          --azahar-user <dir>   Carpeta de datos de Azahar (por defecto se detecta)
          --azahar-exe <ruta>   Ejecutable de Azahar (por defecto se detecta)
          --data <dir>          Carpeta de datos de Poke Manager (backups, caché)
          --lang <es|en|...>    Idioma de los nombres del juego (por defecto es)

        [juego] es el id de título, la versión (US, UM, X...) o parte del nombre.
        Si solo hay una partida no hace falta indicarlo.
        """;

    public static async Task<int> RunAsync(string[] rawArgs)
    {
        try
        {
            var args = new Arguments(rawArgs, Flags);
            var command = args.Next();
            if (command is null or "help" || args.Flag("help"))
            {
                Console.WriteLine(Help);
                return 0;
            }

            var context = new CliContext(
                new AppPaths(args.Option("data")),
                args.Option("azahar-user"),
                args.Option("azahar-exe"),
                GameStringsProvider.Normalize(args.Option("lang")));

            return command switch
            {
                "serve" => await ServeAsync(args, context),
                "games" => Games(args, context),
                "doctor" => Doctor(args, context),
                "backup" => Backup(args, context),
                "trade" => await TradeCommand.RunAsync(args, context),
                _ => throw new UsageException($"Comando desconocido: '{command}'."),
            };
        }
        catch (UsageException e)
        {
            Console.Error.WriteLine($"Error: {e.Message}");
            Console.Error.WriteLine("Ejecuta `poke-manager help` para ver la ayuda.");
            return 2;
        }
        catch (Exception e) when (e is SaveSessionException or BackupException or TradeException or DevUiException or IOException or UnauthorizedAccessException)
        {
            Console.Error.WriteLine($"Error: {e.Message}");
            return 1;
        }
    }

    private static async Task<int> ServeAsync(Arguments args, CliContext context)
    {
        var port = args.IntOption("port", 5177);
        var noBrowser = args.Flag("no-browser");
        var dev = args.Flag("dev");
        args.EnsureConsumed();

        // In development the UI comes from Vite, so the compiled one is neither needed nor touched.
        var webRoot = dev ? null : FindWebRoot();
        var vite = dev ? DevUiLauncher.Launch(DevUiLauncher.CreateViteStartInfo(DevUiLauncher.FindWebFolder(AppContext.BaseDirectory), port)) : null;
        try
        {
            var app = ServerApp.Build(new ServerOptions
            {
                Port = port,
                Language = context.Language,
                AzaharUserDir = context.AzaharUserDir,
                AzaharExecutable = context.AzaharExecutable,
                Paths = context.Paths,
                WebRoot = webRoot,
            });

            await app.StartAsync();
            var url = dev ? DevUiLauncher.Url : $"http://localhost:{port}";
            Console.WriteLine(dev ? $"Poke Manager en modo desarrollo: {url} (API en http://localhost:{port})" : $"Poke Manager en marcha: {url}");
            if (!dev && webRoot is null)
                Console.WriteLine("Aviso: la interfaz web no está compilada (ejecuta `bun run build` en la carpeta web). Solo está disponible la API.");
            Console.WriteLine("Pulsa Ctrl+C para detenerlo.");
            if (!noBrowser)
                OpenBrowser(url);

            if (vite is null)
            {
                await app.WaitForShutdownAsync();
                return 0;
            }

            var viteEnded = vite.Exited;
            var shutdown = app.WaitForShutdownAsync();
            if (await Task.WhenAny(shutdown, viteEnded) == viteEnded)
            {
                Console.Error.WriteLine($"El servidor de Vite terminó (código {viteEnded.Result}). Si bun no está instalado, instálalo y ejecuta `bun install` en la carpeta web.");
                await app.StopAsync();
                return viteEnded.Result == 0 ? 1 : viteEnded.Result;
            }
            return 0;
        }
        finally
        {
            vite?.Dispose();
        }
    }

    private static int Games(Arguments args, CliContext context)
    {
        args.EnsureConsumed();
        var games = SaveDiscovery.FindGames(context.RequireInstall(), context.Language);
        if (games.Count == 0)
        {
            Console.WriteLine("No se encontró ninguna partida de Pokémon en Azahar.");
            return 0;
        }
        foreach (var game in games)
        {
            Console.WriteLine(game.Valid ? $"{game.GameName}  [{game.Version}, gen {game.Generation}]" : $"{game.GameName}  [sin guardado válido]");
            Console.WriteLine($"  id:         {game.Id}");
            if (game.Valid)
                Console.WriteLine($"  entrenador: {game.TrainerName}   tiempo: {game.PlayTime}");
            else
                Console.WriteLine($"  aviso:      {game.Problem}");
            Console.WriteLine($"  guardado:   {game.LastModified:yyyy-MM-dd HH:mm}");
            Console.WriteLine($"  archivo:    {game.SavePath}");
        }
        return 0;
    }

    private static int Doctor(Arguments args, CliContext context)
    {
        args.EnsureConsumed();
        var install = context.Locate();
        if (install is null)
        {
            Console.WriteLine("Azahar: no se encontró la carpeta de datos. Indícala con --azahar-user.");
            return 1;
        }
        Console.WriteLine($"Carpeta de datos:  {install.UserDir}");
        Console.WriteLine($"Configuración:     {install.ConfigFile}{(File.Exists(install.ConfigFile) ? "" : "  (no existe)")}");
        Console.WriteLine($"Tarjeta SD:        {install.SdmcDir}");
        Console.WriteLine($"NAND:              {install.NandDir}");
        Console.WriteLine($"Ejecutable:        {install.Executable ?? "no encontrado (usa --azahar-exe)"}");
        Console.WriteLine($"Servidor de salas: {install.RoomExecutable ?? "no encontrado"}");
        Console.WriteLine($"Carpetas de juegos: {(install.GameDirs.Count == 0 ? "ninguna" : string.Join(", ", install.GameDirs))}");
        Console.WriteLine($"Azahar abierto:    {(AzaharInstall.IsRunning() ? "sí" : "no")}");
        Console.WriteLine($"Datos de Poke Manager: {context.Paths.DataDir}");
        var games = SaveDiscovery.FindGames(install, context.Language);
        Console.WriteLine($"Partidas detectadas: {games.Count}");
        foreach (var game in games)
            Console.WriteLine($"  {game.GameName} — {(game.Valid ? game.TrainerName : "sin guardado válido")} — ROM: {RomFinder.Find(install, game.TitleId) ?? "no encontrada"}");
        return 0;
    }

    private static int Backup(Arguments args, CliContext context)
    {
        var backups = new BackupService(context.Paths);
        var action = args.Require("la acción de backup (create, list, restore, delete, prune)");
        switch (action)
        {
            case "create":
            {
                var gameName = args.Next();
                var label = args.Option("label");
                args.EnsureConsumed();
                var manifest = backups.Create(context.RequireGame(gameName), BackupReason.Manual, label);
                Console.WriteLine($"Backup creado: {manifest.Id}  ({manifest.GameName}, {manifest.TrainerName}, {manifest.PlayTime})");
                return 0;
            }
            case "list":
            {
                var gameName = args.Next();
                args.EnsureConsumed();
                var titleId = gameName is null ? null : context.RequireGame(gameName).TitleId;
                var list = backups.List(titleId);
                if (list.Count == 0)
                {
                    Console.WriteLine("No hay backups.");
                    return 0;
                }
                foreach (var m in list)
                    Console.WriteLine($"{m.Id}  {m.CreatedUtc.ToLocalTime():yyyy-MM-dd HH:mm}  {m.GameName,-22} {m.TrainerName,-12} {m.PlayTime,-10} {m.Reason}{(m.Label is null ? "" : $"  \"{m.Label}\"")}");
                return 0;
            }
            case "restore":
            {
                var id = args.Require("el id del backup");
                var force = args.Flag("force");
                args.EnsureConsumed();
                var manifest = backups.Get(id);
                if (!force && AzaharInstall.IsRunning())
                    throw new BackupException("Azahar está abierto. Ciérralo antes de restaurar (o usa --force).");
                var safety = backups.Restore(id, context.RequireGame(manifest.TitleId));
                Console.WriteLine($"Restaurado {manifest.Id} ({manifest.GameName}, {manifest.PlayTime}).");
                Console.WriteLine($"El estado anterior quedó guardado como {safety.Id}.");
                return 0;
            }
            case "delete":
            {
                var id = args.Require("el id del backup");
                args.EnsureConsumed();
                backups.Delete(backups.Get(id).Id);
                Console.WriteLine($"Backup {id} borrado.");
                return 0;
            }
            case "prune":
            {
                var gameName = args.Next();
                var keep = args.IntOption("keep", 20);
                args.EnsureConsumed();
                var titleId = gameName is null ? null : context.RequireGame(gameName).TitleId;
                var removed = backups.PruneAutomatic(titleId, keep);
                Console.WriteLine($"Backups automáticos borrados: {removed.Count} (se conservan los {keep} más recientes por juego y todos los manuales).");
                return 0;
            }
            default:
                throw new UsageException($"Acción de backup desconocida: '{action}'.");
        }
    }

    /// <summary>The built web UI: next to the executable when published, or web/dist when run from the repository.</summary>
    private static string? FindWebRoot()
    {
        var published = Path.Combine(AppContext.BaseDirectory, "wwwroot");
        if (File.Exists(Path.Combine(published, "index.html")))
            return published;
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
        {
            var dist = Path.Combine(dir.FullName, "web", "dist");
            if (File.Exists(Path.Combine(dist, "index.html")))
                return dist;
        }
        return null;
    }

    private static void OpenBrowser(string url)
    {
        try
        {
            if (OperatingSystem.IsWindows())
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            else
                Process.Start(OperatingSystem.IsMacOS() ? "open" : "xdg-open", url);
        }
        catch (Exception e) when (e is System.ComponentModel.Win32Exception or InvalidOperationException or FileNotFoundException)
        {
            Console.WriteLine($"No se pudo abrir el navegador. Abre {url} manualmente.");
        }
    }
}

public sealed record CliContext(AppPaths Paths, string? AzaharUserDir, string? AzaharExecutable, string Language)
{
    public AzaharInstall? Locate() => AzaharInstall.Locate(AzaharUserDir, AzaharExecutable);

    public AzaharInstall RequireInstall() =>
        Locate() ?? throw new SaveSessionException("No se encontró la carpeta de datos de Azahar. Indícala con --azahar-user.");

    /// <summary>Resolves a game by name; with no name there must be exactly one save.</summary>
    public GameEntry RequireGame(string? name)
    {
        var install = RequireInstall();
        if (name is not null)
            return SaveDiscovery.FindGame(install, name, Language)
                ?? throw new SaveSessionException($"No se encontró ninguna partida que coincida con '{name}'. Usa `poke-manager games` para verlas.");

        var games = SaveDiscovery.FindGames(install, Language);
        return games.Count switch
        {
            0 => throw new SaveSessionException("No se encontró ninguna partida de Pokémon en Azahar."),
            1 => games[0],
            _ => throw new SaveSessionException($"Hay varias partidas ({string.Join(", ", games.Select(g => g.Valid ? g.Version : g.GameName))}). Indica cuál."),
        };
    }
}
