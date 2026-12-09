using System.ComponentModel;
using System.Text.Json;
using System.Text.Json.Serialization.Metadata;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using PokeManager.Core.Azahar;
using PokeManager.Core.Backups;
using PokeManager.Core.Localization;
using PokeManager.Core.Saves;

namespace PokeManager.Server;

/// <summary>
/// The MCP endpoint (<c>/mcp</c>, streamable HTTP) of <c>serve</c>. Its tools work on the same opened saves as the web,
/// so what an AI client changes is visible in the UI and the other way round. Errors come back as MCP tool errors with
/// the message in the server's active language.
/// </summary>
public static class McpEndpoint
{
    public const string Path = "/mcp";

    /// <summary>Same JSON shape as the web API (camelCase).</summary>
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        TypeInfoResolver = new DefaultJsonTypeInfoResolver(),
    };

    public static void AddServices(IServiceCollection services)
    {
        services.AddMcpServer(o => o.ServerInfo = new() { Name = "poke-manager", Version = "1.0.0" })
            .WithHttpTransport(t => t.Stateless = true)
            .WithRequestFilters(f => f.AddCallToolFilter(next => async (context, cancel) =>
            {
                try
                {
                    return await next(context, cancel);
                }
                catch (LocalizedException e)
                {
                    var language = context.Services!.GetRequiredService<LanguageSettings>();
                    return new CallToolResult { IsError = true, Content = [new TextContentBlock { Text = e.Localize(language.Active) }] };
                }
            }))
            .WithTools<McpGameTools>(Json)
            .WithTools<McpSlotTools>(Json)
            .WithTools<McpBuildTools>(Json)
            .WithTools<McpBackupTools>(Json);
    }

    public static void Map(WebApplication app) => app.MapMcp(Path);

    /// <summary>The open session of a game; tools never open one implicitly.</summary>
    internal static SaveSession Session(this SessionStore sessions, string gameId) =>
        sessions.Find(gameId) ?? throw new NotFoundException("server.sessionClosed");

    /// <summary>The session validates the kind and the ranges, with the same errors as the web API.</summary>
    internal static SlotRef Slot(string kind, int box, int slot) => new(kind, box, slot);

    /// <summary>Decodes a base64 file, refusing it before decoding when it is too large.</summary>
    internal static byte[] FromBase64(string data, int maxBytes, Func<LocalizedException> badSize, Func<LocalizedException> badFormat)
    {
        if (data.Length > (maxBytes + 2) / 3 * 4)
            throw badSize();
        byte[] bytes;
        try
        {
            bytes = Convert.FromBase64String(data);
        }
        catch (FormatException)
        {
            throw badFormat();
        }
        if (bytes.Length == 0 || bytes.Length > maxBytes)
            throw badSize();
        return bytes;
    }
}

public sealed record McpOpenedGame(string Id, SaveInfo Info);

public sealed record McpFile(string FileName, string DataBase64);

public sealed record McpDeleted(string Id);

internal static class McpText
{
    public const string GameId = "Game id, as returned by list_games.";
    public const string Kind = "\"box\" or \"party\".";
    public const string Box = "Box index, starting at 0 (ignored for the party).";
    public const string Slot = "Slot index, starting at 0 (0-29 in a box, 0-5 in the party).";
    public const string BackupId = "Backup id, as returned by list_backups.";
    public const string InMemory = " Changes stay in memory until save_game.";
}

[McpServerToolType]
public sealed class McpGameTools(SessionStore sessions, AzaharLocator locator, ServerOptions options, LanguageSettings language, BackupService backups)
{
    [McpServerTool(Name = "list_games", ReadOnly = true)]
    [Description("Lists the Pokémon saves found in Azahar, with whether each one is open, has unsaved changes (dirty) and how many backups it has.")]
    public IReadOnlyList<GameDto> ListGames()
    {
        var install = locator.Locate();
        if (install is null)
            return [];
        return [.. SaveDiscovery.FindGames(install, language.Active).Select(g =>
        {
            var session = sessions.Find(g.Id);
            return new GameDto(g, session is not null, session?.Dirty ?? false, backups.List(g.TitleId).Count);
        })];
    }

    [McpServerTool(Name = "open_game", Idempotent = true)]
    [Description("Opens (selects) a save so the other tools can read and change it. An already open save is reused with its unsaved changes unless reload is true.")]
    public McpOpenedGame OpenGame(
        [Description(McpText.GameId)] string gameId,
        [Description("Discard unsaved changes and read the file again.")] bool reload = false)
    {
        var session = sessions.Open(gameId, reload);
        return new McpOpenedGame(session.Game!.Id, session.GetInfo());
    }

    [McpServerTool(Name = "azahar_status", ReadOnly = true)]
    [Description("Tells whether Azahar is installed and running (saving is unsafe while it runs), its executable and folders, and the app's data folder.")]
    public StatusDto AzaharStatus()
    {
        var install = locator.Locate();
        return new StatusDto(install is not null, install?.UserDir, install?.SdmcDir, install?.Executable,
            locator.IsRunning(), options.Paths.DataDir, language.Active);
    }

    [McpServerTool(Name = "save_game", Destructive = true)]
    [Description("Writes the open save's changes to disk. A backup is taken first and returned. Refused while Azahar is running or when the file changed on disk, unless force is true.")]
    public WriteResponse SaveGame(
        [Description(McpText.GameId)] string gameId,
        [Description("Write even if Azahar is running or the file changed on disk. Unsafe: the game may overwrite it.")] bool force = false)
    {
        var session = sessions.Session(gameId);
        var backup = session.WriteToDisk(backups, force, locator.IsRunning);
        return new WriteResponse(session.GetInfo(), backup);
    }

    [McpServerTool(Name = "discard_changes", Destructive = true)]
    [Description("Throws away the unsaved changes of an open save by reading it again from disk.")]
    public SaveInfo DiscardChanges([Description(McpText.GameId)] string gameId)
    {
        sessions.Session(gameId);
        return sessions.Open(gameId, reload: true).GetInfo();
    }
}

[McpServerToolType]
public sealed class McpSlotTools(SessionStore sessions)
{
    private const int MaxImportBytes = 4096;

    [McpServerTool(Name = "list_boxes", ReadOnly = true)]
    [Description("Lists the boxes of an open save with their names and how many Pokémon each holds.")]
    public IReadOnlyList<BoxInfo> ListBoxes([Description(McpText.GameId)] string gameId) =>
        sessions.Session(gameId).GetBoxes();

    [McpServerTool(Name = "get_box", ReadOnly = true)]
    [Description("Returns the content of one box: every slot with its Pokémon summary or empty.")]
    public BoxDto GetBox([Description(McpText.GameId)] string gameId, [Description(McpText.Box)] int box) =>
        sessions.Session(gameId).GetBox(box);

    [McpServerTool(Name = "get_party", ReadOnly = true)]
    [Description("Returns the Pokémon in the party.")]
    public IReadOnlyList<PokemonSummary> GetParty([Description(McpText.GameId)] string gameId) =>
        sessions.Session(gameId).GetParty();

    [McpServerTool(Name = "get_pokemon", ReadOnly = true)]
    [Description("Returns the full detail of the Pokémon in a slot: nature, ability, IVs, EVs, stats, moves, learnset and legality.")]
    public PokemonDetail GetPokemon(
        [Description(McpText.GameId)] string gameId,
        [Description(McpText.Kind)] string kind, [Description(McpText.Box)] int box, [Description(McpText.Slot)] int slot) =>
        sessions.Session(gameId).GetPokemon(McpEndpoint.Slot(kind, box, slot));

    [McpServerTool(Name = "move_pokemon")]
    [Description("Moves a Pokémon between box and party slots; when the destination is occupied the two are swapped." + McpText.InMemory)]
    public SaveInfo MovePokemon(
        [Description(McpText.GameId)] string gameId,
        [Description("Origin: " + McpText.Kind)] string fromKind, [Description("Origin: " + McpText.Box)] int fromBox, [Description("Origin: " + McpText.Slot)] int fromSlot,
        [Description("Destination: " + McpText.Kind)] string toKind, [Description("Destination: " + McpText.Box)] int toBox, [Description("Destination: " + McpText.Slot)] int toSlot)
    {
        var session = sessions.Session(gameId);
        session.Move(McpEndpoint.Slot(fromKind, fromBox, fromSlot), McpEndpoint.Slot(toKind, toBox, toSlot));
        return session.GetInfo();
    }

    [McpServerTool(Name = "clone_pokemon")]
    [Description("Copies a Pokémon into another slot, leaving the original in place." + McpText.InMemory)]
    public SaveInfo ClonePokemon(
        [Description(McpText.GameId)] string gameId,
        [Description("Origin: " + McpText.Kind)] string fromKind, [Description("Origin: " + McpText.Box)] int fromBox, [Description("Origin: " + McpText.Slot)] int fromSlot,
        [Description("Destination: " + McpText.Kind)] string toKind, [Description("Destination: " + McpText.Box)] int toBox, [Description("Destination: " + McpText.Slot)] int toSlot)
    {
        var session = sessions.Session(gameId);
        session.Clone(McpEndpoint.Slot(fromKind, fromBox, fromSlot), McpEndpoint.Slot(toKind, toBox, toSlot));
        return session.GetInfo();
    }

    [McpServerTool(Name = "delete_pokemon", Destructive = true)]
    [Description("Releases the Pokémon in a slot, leaving it empty." + McpText.InMemory)]
    public SaveInfo DeletePokemon(
        [Description(McpText.GameId)] string gameId,
        [Description(McpText.Kind)] string kind, [Description(McpText.Box)] int box, [Description(McpText.Slot)] int slot)
    {
        var session = sessions.Session(gameId);
        session.Delete(McpEndpoint.Slot(kind, box, slot));
        return session.GetInfo();
    }

    [McpServerTool(Name = "export_pokemon", ReadOnly = true)]
    [Description("Exports the Pokémon in a slot as a .pk* file, returned as base64 with its file name.")]
    public McpFile ExportPokemon(
        [Description(McpText.GameId)] string gameId,
        [Description(McpText.Kind)] string kind, [Description(McpText.Box)] int box, [Description(McpText.Slot)] int slot)
    {
        var (data, fileName) = sessions.Session(gameId).Export(McpEndpoint.Slot(kind, box, slot));
        return new McpFile(fileName, Convert.ToBase64String(data));
    }

    [McpServerTool(Name = "import_pokemon")]
    [Description("Imports a .pk* file (base64) into a slot, converting it to the game's format when possible." + McpText.InMemory)]
    public PokemonDetail ImportPokemon(
        [Description(McpText.GameId)] string gameId,
        [Description(McpText.Kind)] string kind, [Description(McpText.Box)] int box, [Description(McpText.Slot)] int slot,
        [Description("Content of the .pk* file in base64.")] string dataBase64)
    {
        var session = sessions.Session(gameId);
        var data = McpEndpoint.FromBase64(dataBase64, MaxImportBytes,
            () => new SaveSessionException("import.badSize"), () => new SaveSessionException("import.invalidFile"));
        return session.Import(McpEndpoint.Slot(kind, box, slot), data);
    }
}

[McpServerToolType]
public sealed class McpBuildTools(SessionStore sessions)
{
    [McpServerTool(Name = "get_recommended_build", ReadOnly = true)]
    [Description("Returns the recommended build (role, nature, EV spread and up to four moves) of the Pokémon in a slot, or of a species when species is given instead of a slot. It is the same recommendation as the Pokédex tab.")]
    public RecommendationDto GetRecommendedBuild(
        [Description(McpText.GameId)] string gameId,
        [Description("National Pokédex number; when set the slot is ignored.")] int? species = null,
        [Description("Form of the species (0 is the base form).")] int? form = null,
        [Description(McpText.Kind)] string kind = SlotRef.BoxKind,
        [Description(McpText.Box)] int box = 0,
        [Description(McpText.Slot)] int slot = 0)
    {
        var session = sessions.Session(gameId);
        if (species is { } id)
            return Build(session, id, form ?? 0);
        var summary = session.GetPokemon(McpEndpoint.Slot(kind, box, slot)).Summary;
        return Build(session, summary.Species, summary.Form);
    }

    [McpServerTool(Name = "equip_recommended_build")]
    [Description("Applies the recommended build to the Pokémon in a slot: sets its nature, EVs and moves." + McpText.InMemory)]
    public PokemonDetail EquipRecommendedBuild(
        [Description(McpText.GameId)] string gameId,
        [Description(McpText.Kind)] string kind, [Description(McpText.Box)] int box, [Description(McpText.Slot)] int slot)
    {
        var session = sessions.Session(gameId);
        var loc = McpEndpoint.Slot(kind, box, slot);
        var summary = session.GetPokemon(loc).Summary;
        var build = Build(session, summary.Species, summary.Form);
        return session.Update(loc, new PokemonEdit
        {
            Nature = build.Nature,
            Evs = build.Evs,
            Moves = [.. build.Moves.Select(m => m.Id)],
        });
    }

    private static RecommendationDto Build(SaveSession session, int species, int form) =>
        (session.GetPokedexDetail(species, form) ?? throw new NotFoundException("species.missing")).Recommendation;
}

[McpServerToolType]
public sealed class McpBackupTools(SessionStore sessions, AzaharLocator locator, LanguageSettings language, BackupService backups)
{
    [McpServerTool(Name = "create_backup")]
    [Description("Takes a manual backup of a game's save file as it is on disk (unsaved changes are not included).")]
    public BackupManifest CreateBackup(
        [Description(McpText.GameId)] string gameId,
        [Description("Optional label to recognize the backup.")] string? label = null) =>
        backups.Create(RequireGame(gameId), BackupReason.Manual, label);

    [McpServerTool(Name = "list_backups", ReadOnly = true)]
    [Description("Lists the backups, newest first, optionally only those of one game (title id or game id).")]
    public IReadOnlyList<BackupManifest> ListBackups([Description("Title id or game id to filter by.")] string? titleId = null) =>
        backups.List(titleId);

    [McpServerTool(Name = "export_backup", ReadOnly = true)]
    [Description("Exports a backup as a .zip archive, returned as base64 with its file name.")]
    public McpFile ExportBackup([Description(McpText.BackupId)] string backupId)
    {
        using var buffer = new MemoryStream();
        backups.Export(backupId, buffer);
        return new McpFile($"poke-manager-backup-{backupId}.zip", Convert.ToBase64String(buffer.ToArray()));
    }

    [McpServerTool(Name = "import_backup")]
    [Description("Imports a backup archive (.zip in base64, as export_backup returns) as a new backup with reason \"imported\". It does not touch the save file.")]
    public BackupManifest ImportBackup(
        [Description("The .zip archive in base64.")] string dataBase64,
        [Description("Title id to assign when the archive has none.")] string? titleId = null,
        [Description("Optional label.")] string? label = null,
        [Description("Original file name, kept for reference.")] string? fileName = null)
    {
        var data = McpEndpoint.FromBase64(dataBase64, BackupService.MaxArchiveBytes,
            () => new BackupException("backup.badSize"), () => new BackupException("backup.badSize"));
        using var archive = new MemoryStream(data);
        return backups.Import(archive, titleId, label, fileName);
    }

    [McpServerTool(Name = "restore_backup", Destructive = true)]
    [Description("Puts a backup back as the game's save file. A safety backup of the current file is taken first and the game's open session is closed. Refused while Azahar is running unless force is true.")]
    public RestoreResponse RestoreBackup(
        [Description(McpText.BackupId)] string backupId,
        [Description("Restore even if Azahar is running. Unsafe: the game may overwrite it.")] bool force = false)
    {
        var manifest = backups.Get(backupId);
        if (!force && locator.IsRunning())
            throw new BackupException("backup.azaharOpenRestore");
        var game = RequireGame(manifest.TitleId);
        var safety = backups.Restore(backupId, game);
        sessions.Close(game.Id); // the opened copy no longer matches the file on disk
        return new RestoreResponse(manifest, safety);
    }

    [McpServerTool(Name = "delete_backup", Destructive = true)]
    [Description("Deletes a backup permanently.")]
    public McpDeleted DeleteBackup([Description(McpText.BackupId)] string backupId)
    {
        backups.Get(backupId);
        backups.Delete(backupId);
        return new McpDeleted(backupId);
    }

    private GameEntry RequireGame(string idOrTitle) =>
        SaveDiscovery.FindGame(locator.Require(), idOrTitle, language.Active)
        ?? throw new BackupException("server.gameNotFound", idOrTitle);
}
