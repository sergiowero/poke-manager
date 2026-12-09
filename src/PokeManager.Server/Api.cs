using Microsoft.AspNetCore.Http.Features;
using PokeManager.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Backups;
using PokeManager.Core.Localization;
using PokeManager.Core.Saves;

namespace PokeManager.Server;

public sealed record StatusDto(
    bool AzaharFound, string? UserDir, string? SdmcDir, string? Executable, bool AzaharRunning, string DataDir, string Language,
    bool MelonDsFound = false, string? MelonDsConfigFile = null, IReadOnlyList<string>? MelonDsSaveDirs = null, bool MelonDsRunning = false)
{
    public static StatusDto Build(EmulatorLocator locator, ServerOptions options, string language)
    {
        var install = locator.Locate();
        var melon = locator.LocateMelonDs();
        return new StatusDto(install is not null, install?.UserDir, install?.SdmcDir, install?.Executable,
            locator.Catalog.IsAzaharRunning(), options.Paths.DataDir, language,
            melon is not null, melon?.ConfigFile, melon?.SaveDirs ?? [], locator.Catalog.IsMelonDsRunning());
    }
}

public sealed record LanguageRequest(string? Language);

public sealed record LanguageDto(string Language);

public sealed record GameDto(GameEntry Game, bool Open, bool Dirty, int Backups);

public sealed record OpenRequest(string GameId, bool Reload = false);

public sealed record WriteRequest(bool Force = false);

public sealed record WriteResponse(SaveInfo Info, BackupManifest? Backup);

public sealed record SlotPair(SlotRef From, SlotRef To);

public sealed record CreateBackupRequest(string GameId, string? Label);

public sealed record RestoreRequest(bool Force = false);

public sealed record RestoreResponse(BackupManifest Restored, BackupManifest SafetyBackup);

public static class Api
{
    private const int MaxImportBytes = 4096;
    private const int DefaultMatchupLevel = 50;

    public static void Map(WebApplication app)
    {
        var api = app.MapGroup("/api");

        api.MapGet("/status", (EmulatorLocator locator, ServerOptions options, LanguageSettings language) =>
            StatusDto.Build(locator, options, language.Active));

        // Changes the language of the whole server; open games switch their names without losing unsaved changes.
        api.MapPut("/language", (LanguageRequest? request, LanguageSettings language, SessionStore sessions) =>
        {
            var active = language.Set(request?.Language);
            sessions.SetLanguage(active);
            return new LanguageDto(active);
        });

        api.MapGet("/games", (EmulatorLocator locator, SessionStore sessions, BackupService backups, LanguageSettings language) =>
        {
            return locator.Catalog.FindGames(language.Active)
                .Select(g =>
                {
                    var session = sessions.Find(g.Id);
                    return new GameDto(g, session is not null, session?.Dirty ?? false, backups.List(g.TitleId).Count);
                })
                .ToList();
        });

        MapSaves(api);
        MapBackups(api);

        api.MapGet("/sprites/{kind}/{**key}", async (string kind, string key, SpriteCache sprites, HttpContext context) =>
        {
            var file = await sprites.GetAsync(kind, key, context.RequestAborted);
            if (file is null)
                return Results.NotFound();
            context.Response.Headers.CacheControl = "public, max-age=604800";
            return Results.File(file, "image/png");
        });
    }

    private static void MapSaves(RouteGroupBuilder api)
    {
        api.MapPost("/saves/open", (OpenRequest request, SessionStore sessions) =>
        {
            var session = sessions.Open(request.GameId, request.Reload);
            return new { Id = session.Game!.Id, Info = session.GetInfo() };
        });

        var save = api.MapGroup("/saves/{id}");

        save.MapGet("", (string id, SessionStore s) => Session(s, id).GetInfo());
        save.MapGet("/meta", (string id, SessionStore s) => Session(s, id).GetMeta());
        save.MapGet("/boxes", (string id, SessionStore s) => Session(s, id).GetBoxes());
        save.MapGet("/boxes/{box:int}", (string id, int box, SessionStore s) => Session(s, id).GetBox(box));
        save.MapGet("/party", (string id, SessionStore s) => Session(s, id).GetParty());

        save.MapPost("/write", (string id, WriteRequest? request, SessionStore s, BackupService backups, EmulatorLocator locator) =>
        {
            var session = Session(s, id);
            var backup = session.WriteToDisk(backups, request?.Force ?? false, () => locator.IsRunning(session.Game));
            return new WriteResponse(session.GetInfo(), backup);
        });

        save.MapPost("/revert", (string id, SessionStore s) => s.Open(id, reload: true).GetInfo());

        save.MapGet("/species/{species:int}", (string id, int species, int? form, SessionStore s) =>
            Session(s, id).GetSpeciesOptions(species, form ?? 0));

        save.MapGet("/matchup/{species:int}", (string id, int species, int? form, int? level, SessionStore s) =>
            Session(s, id).GetMatchup(species, form ?? 0, level ?? DefaultMatchupLevel));

        save.MapGet("/pokedex", (string id, SessionStore s) => Session(s, id).GetPokedex());
        save.MapGet("/pokedex/{species:int}", (string id, int species, int? form, int? level, SessionStore s) =>
            Session(s, id).GetPokedexDetail(species, form ?? 0, level ?? DefaultMatchupLevel) ?? throw new NotFoundException("species.missing"));

        const string slot = "/slots/{kind}/{box:int}/{slot:int}";
        save.MapGet(slot, (string id, string kind, int box, int slot, SessionStore s) =>
            Session(s, id).GetPokemon(new SlotRef(kind, box, slot)));
        save.MapPut(slot, (string id, string kind, int box, int slot, PokemonEdit edit, SessionStore s) =>
            Session(s, id).Update(new SlotRef(kind, box, slot), edit));
        save.MapDelete(slot, (string id, string kind, int box, int slot, SessionStore s) =>
        {
            Session(s, id).Delete(new SlotRef(kind, box, slot));
            return Results.NoContent();
        });
        save.MapGet(slot + "/legality", (string id, string kind, int box, int slot, SessionStore s) =>
            Session(s, id).GetLegality(new SlotRef(kind, box, slot)));
        save.MapGet(slot + "/export", (string id, string kind, int box, int slot, SessionStore s) =>
        {
            var (data, fileName) = Session(s, id).Export(new SlotRef(kind, box, slot));
            return Results.File(data, "application/octet-stream", fileName);
        });
        save.MapPost(slot + "/import", async (string id, string kind, int box, int slot, HttpRequest request, SessionStore s) =>
        {
            using var buffer = new MemoryStream();
            await request.Body.CopyToAsync(buffer);
            if (buffer.Length is 0 or > MaxImportBytes)
                throw new SaveSessionException("import.badSize");
            return Session(s, id).Import(new SlotRef(kind, box, slot), buffer.ToArray());
        });

        save.MapPost("/slots/move", (string id, SlotPair pair, SessionStore s) =>
        {
            Session(s, id).Move(pair.From, pair.To);
            return Results.NoContent();
        });
        save.MapPost("/slots/clone", (string id, SlotPair pair, SessionStore s) =>
        {
            Session(s, id).Clone(pair.From, pair.To);
            return Results.NoContent();
        });

        save.MapGet("/trainer", (string id, SessionStore s) => Session(s, id).GetTrainer());
        save.MapPut("/trainer", (string id, TrainerEdit edit, SessionStore s) => Session(s, id).UpdateTrainer(edit));

        save.MapGet("/inventory", (string id, SessionStore s) => Session(s, id).GetInventory());
        save.MapPut("/inventory/{type}", (string id, string type, List<ItemCount> items, SessionStore s) =>
            Session(s, id).SetPouch(type, items));
    }

    private static void MapBackups(RouteGroupBuilder api)
    {
        api.MapGet("/backups", (string? titleId, BackupService backups) => backups.List(titleId));

        api.MapPost("/backups", (CreateBackupRequest request, EmulatorLocator locator, BackupService backups, LanguageSettings language) =>
            backups.Create(RequireGame(locator, language, request.GameId), BackupReason.Manual, request.Label));

        api.MapGet("/backups/{backupId}/export", (string backupId, BackupService backups) =>
        {
            using var buffer = new MemoryStream();
            backups.Export(backupId, buffer);
            return Results.File(buffer.ToArray(), "application/zip", $"poke-manager-backup-{backupId}.zip");
        });

        api.MapPost("/backups/import", async (string? titleId, string? label, string? fileName, HttpRequest request, BackupService backups) =>
        {
            // Kestrel's default body limit (30 MB) is lower than ours, so raise it here and enforce our own below.
            var limit = request.HttpContext.Features.Get<IHttpMaxRequestBodySizeFeature>();
            if (limit is { IsReadOnly: false })
                limit.MaxRequestBodySize = BackupService.MaxArchiveBytes + 1;
            if (request.ContentLength > BackupService.MaxArchiveBytes)
                throw new BackupException("backup.badSize");

            using var buffer = new MemoryStream();
            var chunk = new byte[81920];
            int read;
            while ((read = await request.Body.ReadAsync(chunk)) > 0)
            {
                if (buffer.Length + read > BackupService.MaxArchiveBytes)
                    throw new BackupException("backup.badSize");
                buffer.Write(chunk, 0, read);
            }
            if (buffer.Length == 0)
                throw new BackupException("backup.badSize");
            buffer.Position = 0;
            return backups.Import(buffer, titleId, label, fileName);
        });

        api.MapPost("/backups/{backupId}/restore", (string backupId, RestoreRequest? request, EmulatorLocator locator,
            BackupService backups, SessionStore sessions, LanguageSettings language) =>
        {
            var manifest = backups.Get(backupId);
            var game = RequireGame(locator, language, manifest.TitleId);
            if (request?.Force != true && locator.IsRunning(game))
                throw EmulatorLocator.RunningRestoreError(game);
            var safety = backups.Restore(backupId, game);
            sessions.Close(game.Id); // the opened copy no longer matches the file on disk
            return new RestoreResponse(manifest, safety);
        });

        api.MapDelete("/backups/{backupId}", (string backupId, BackupService backups) =>
        {
            backups.Delete(backupId);
            return Results.NoContent();
        });
    }

    private static SaveSession Session(SessionStore sessions, string id) =>
        sessions.Find(id) ?? throw new NotFoundException("server.sessionClosed");

    private static GameEntry RequireGame(EmulatorLocator locator, LanguageSettings language, string idOrTitle) =>
        locator.FindGame(idOrTitle, language.Active)
        ?? throw new BackupException("server.gameNotFound", idOrTitle);
}
