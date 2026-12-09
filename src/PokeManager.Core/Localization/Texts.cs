using System.Globalization;

namespace PokeManager.Core.Localization;

/// <summary>Catalog of the application's own texts by key, with a Spanish and an English translation each.</summary>
public static class Texts
{
    public const string DefaultLanguage = "es";

    public static IReadOnlyList<string> Languages { get; } = ["es", "en"];

    public static bool IsSupported(string? language) =>
        language is not null && Languages.Contains(language, StringComparer.OrdinalIgnoreCase);

    /// <summary>The language when supported (case-insensitive), otherwise the default one.</summary>
    public static string Normalize(string? language) =>
        Languages.FirstOrDefault(l => l.Equals(language?.Trim(), StringComparison.OrdinalIgnoreCase)) ?? DefaultLanguage;

    /// <summary>The other supported language.</summary>
    public static string Secondary(string? language) => Normalize(language) == "es" ? "en" : "es";

    public static IReadOnlyCollection<string> Keys => Catalog.Keys;

    public static string Get(string key, string? language, params object?[] args)
    {
        if (!Catalog.TryGetValue(key, out var text))
            return key;
        var template = Normalize(language) == "en" ? text.En : text.Es;
        return args.Length == 0 ? template : string.Format(CultureInfo.InvariantCulture, template, args);
    }

    public static (string Es, string En) Raw(string key) => Catalog[key];

    private static readonly Dictionary<string, (string Es, string En)> Catalog = new()
    {
        // Saves and slots
        ["save.notFound"] = ("No existe el archivo de guardado: {0}", "The save file does not exist: {0}"),
        ["save.unrecognized"] = ("PKHeX no reconoce este archivo como un save de Pokémon: {0}", "PKHeX does not recognize this file as a Pokémon save: {0}"),
        ["save.unsaved"] = (
            "El archivo de guardado existe pero el juego todavía no ha guardado en él (no tiene datos válidos). Guarda la partida dentro del juego y vuelve a intentarlo.",
            "The save file exists but the game has not saved to it yet (it has no valid data). Save inside the game and try again."),
        ["slot.party"] = ("equipo {0}", "party {0}"),
        ["slot.box"] = ("caja {0}, hueco {1}", "box {0}, slot {1}"),
        ["slot.noPokemon"] = ("No hay ningún Pokémon en {0}.", "There is no Pokémon in {0}."),
        ["slot.locked"] = (
            "El hueco ({0}) está bloqueado por el juego (equipo de combate u otro uso) y no se puede modificar.",
            "Slot ({0}) is locked by the game (battle team or another use) and cannot be changed."),
        ["slot.invalidParty"] = ("Hueco de equipo no válido.", "Invalid party slot."),
        ["slot.invalidBox"] = ("Hueco de caja no válido.", "Invalid box slot."),
        ["slot.unknownKind"] = ("Tipo de hueco desconocido: '{0}'.", "Unknown slot type: '{0}'."),
        ["box.missing"] = ("La caja {0} no existe.", "Box {0} does not exist."),
        ["box.defaultName"] = ("Caja {0}", "Box {0}"),
        ["party.cannotEmpty"] = ("El equipo no puede quedarse vacío.", "The party cannot be left empty."),
        ["create.needSpecies"] = ("Para crear un Pokémon en un hueco vacío hay que elegir la especie.", "To create a Pokémon in an empty slot you must pick a species."),
        ["species.notInGame"] = ("Esta especie o forma no existe en este juego.", "This species or form does not exist in this game."),
        ["species.invalid"] = ("Especie no válida para este juego.", "Invalid species for this game."),
        ["species.missing"] = ("Esa especie no existe en este juego.", "That species does not exist in this game."),
        ["form.normal"] = ("Normal", "Normal"),
        ["form.number"] = ("Forma {0}", "Form {0}"),
        ["import.invalidFile"] = ("El archivo no es un Pokémon válido (.pk*).", "The file is not a valid Pokémon (.pk*)."),
        ["import.noPokemon"] = ("El archivo no contiene ningún Pokémon.", "The file does not contain any Pokémon."),
        ["import.cannotTransfer"] = ("Este Pokémon no se puede transferir a {0}: {1}.", "This Pokémon cannot be transferred to {0}: {1}."),
        ["import.badSize"] = ("El archivo no tiene el tamaño de un Pokémon (.pk*).", "The file is not the size of a Pokémon (.pk*)."),
        ["legality.failed"] = ("No se pudo analizar la legalidad: {0}", "The legality check failed: {0}"),
        ["write.azaharOpen"] = (
            "Azahar está abierto. Ciérralo antes de guardar: si el juego vuelve a guardar, sobrescribirá estos cambios.",
            "Azahar is running. Close it before saving: if the game saves again it will overwrite these changes."),
        ["write.melonDsOpen"] = (
            "melonDS está abierto. Ciérralo antes de guardar: si el juego vuelve a guardar, sobrescribirá estos cambios.",
            "melonDS is running. Close it before saving: if the game saves again it will overwrite these changes."),
        ["write.changedOnDisk"] = (
            "El archivo de guardado cambió en disco desde que se abrió (¿guardaste en el juego?). Vuelve a cargar la partida o fuerza el guardado.",
            "The save file changed on disk since it was opened (did you save in the game?). Reload the game or force the save."),

        // Trainer and bag
        ["trainer.nameLength"] = ("El nombre debe tener entre 1 y {0} caracteres.", "The name must be between 1 and {0} characters."),
        ["trainer.tidRange"] = ("El ID de entrenador debe estar entre 0 y {0}.", "The trainer ID must be between 0 and {0}."),
        ["trainer.sidRange"] = ("El ID secreto debe estar entre 0 y {0}.", "The secret ID must be between 0 and {0}."),
        ["pouch.unknown"] = ("Bolsillo desconocido: '{0}'.", "Unknown pouch: '{0}'."),
        ["pouch.missing"] = ("Este juego no tiene el bolsillo '{0}'.", "This game has no '{0}' pouch."),
        ["pouch.duplicates"] = ("Hay objetos repetidos en el bolsillo.", "The pouch has repeated items."),
        ["pouch.tooMany"] = ("El bolsillo admite como máximo {0} objetos distintos.", "The pouch holds at most {0} different items."),
        ["pouch.notBelong"] = ("'{0}' no pertenece a este bolsillo.", "'{0}' does not belong in this pouch."),
        ["pouch.Items"] = ("Objetos", "Items"),
        ["pouch.KeyItems"] = ("Objetos clave", "Key items"),
        ["pouch.TMHMs"] = ("MT y MO", "TMs & HMs"),
        ["pouch.Medicine"] = ("Medicinas", "Medicine"),
        ["pouch.Berries"] = ("Bayas", "Berries"),
        ["pouch.Balls"] = ("Poké Balls", "Poké Balls"),
        ["pouch.BattleItems"] = ("Objetos de combate", "Battle items"),
        ["pouch.MailItems"] = ("Cartas", "Mail"),
        ["pouch.PCItems"] = ("Objetos del PC", "PC items"),
        ["pouch.FreeSpace"] = ("Espacio libre", "Free space"),
        ["pouch.ZCrystals"] = ("Cristales Z", "Z-Crystals"),
        ["pouch.Candy"] = ("Caramelos", "Candy"),
        ["pouch.Treasure"] = ("Tesoros", "Treasure"),
        ["pouch.Ingredients"] = ("Ingredientes", "Ingredients"),
        ["pouch.MegaStones"] = ("Megapiedras", "Mega Stones"),

        // Pokémon editing
        ["edit.nickname"] = ("El mote admite como máximo {0} caracteres.", "The nickname allows at most {0} characters."),
        ["edit.nature"] = ("Naturaleza no válida.", "Invalid nature."),
        ["edit.ability"] = ("Habilidad no válida para esta especie.", "Invalid ability for this species."),
        ["edit.item"] = ("Objeto no válido para este juego.", "Invalid item for this game."),
        ["edit.gender"] = ("Género no válido para esta especie.", "Invalid gender for this species."),
        ["edit.evTotal"] = ("La suma de EVs no puede superar {0} (ahora suma {1}).", "The EV total cannot exceed {0} (it is now {1})."),
        ["edit.moveRequired"] = ("Un Pokémon necesita al menos un movimiento.", "A Pokémon needs at least one move."),
        ["edit.ppUps"] = ("Se esperaban 4 valores de Más PP.", "Expected 4 PP Up values."),
        ["edit.otName"] = ("El nombre del entrenador debe tener entre 1 y {0} caracteres.", "The trainer name must be between 1 and {0} characters."),
        ["edit.ball"] = ("Poké Ball no válida para este juego.", "Invalid Poké Ball for this game."),
        ["edit.metDate"] = ("La fecha de encuentro debe tener el formato aaaa-mm-dd.", "The met date must use the yyyy-mm-dd format."),
        ["edit.moveCount"] = ("Se esperaban 4 movimientos.", "Expected 4 moves."),
        ["edit.relearnCount"] = ("Se esperaban 4 movimientos recordables.", "Expected 4 relearn moves."),
        ["edit.moveInvalid"] = ("Movimiento no válido para este juego: {0}.", "Invalid move for this game: {0}."),
        ["edit.moveRepeated"] = ("No se puede repetir un movimiento.", "A move cannot be repeated."),
        ["edit.relearnRepeated"] = ("No se puede repetir un movimiento recordable.", "A relearn move cannot be repeated."),
        ["edit.sixIvs"] = ("Se esperaban 6 valores de IVs (PS, Atq, Def, AtEsp, DefEsp, Vel).", "Expected 6 IV values (HP, Atk, Def, SpA, SpD, Spe)."),
        ["edit.sixEvs"] = ("Se esperaban 6 valores de EVs (PS, Atq, Def, AtEsp, DefEsp, Vel).", "Expected 6 EV values (HP, Atk, Def, SpA, SpD, Spe)."),

        // Backups and trading
        ["backup.noDataDir"] = ("No existe el directorio de guardado: {0}", "The save directory does not exist: {0}"),
        ["backup.notFound"] = ("No existe el backup '{0}'.", "Backup '{0}' does not exist."),
        ["backup.wrongGame"] = ("El backup es de {0} ({1}) y no del juego elegido ({2}).", "The backup is for {0} ({1}), not the chosen game ({2})."),
        ["backup.empty"] = ("El backup '{0}' no contiene datos.", "Backup '{0}' contains no data."),
        ["backup.invalidId"] = ("Identificador de backup no válido: '{0}'.", "Invalid backup identifier: '{0}'."),
        ["backup.invalidFile"] = ("El archivo no es un archivo de backup válido de Poke Manager.", "The file is not a valid Poke Manager backup file."),
        ["backup.corrupt"] = ("El archivo de backup está dañado: la partida que contiene no coincide con su firma.", "The backup file is damaged: the save it contains does not match its checksum."),
        ["backup.badSize"] = ("El archivo de backup está vacío o es demasiado grande.", "The backup file is empty or too large."),
        ["backup.azaharOpenRestore"] = ("Azahar está abierto. Ciérralo antes de restaurar un backup.", "Azahar is running. Close it before restoring a backup."),
        ["backup.melonDsOpenRestore"] = ("melonDS está abierto. Ciérralo antes de restaurar un backup.", "melonDS is running. Close it before restoring a backup."),
        ["trade.badSource"] = ("Origen no válido: '{0}'. Usa main, empty o backup:<id>.", "Invalid source: '{0}'. Use main, empty or backup:<id>."),
        ["trade.notInSd"] = ("La partida no está dentro de la tarjeta SD de Azahar.", "The game is not inside Azahar's SD card."),
        ["trade.otherGame"] = ("El backup '{0}' es de otro juego ({1}).", "Backup '{0}' belongs to another game ({1})."),

        // Pokédex
        ["region.kanto"] = ("Kanto", "Kanto"),
        ["region.johto"] = ("Johto", "Johto"),
        ["region.hoenn"] = ("Hoenn", "Hoenn"),
        ["region.sinnoh"] = ("Sinnoh", "Sinnoh"),
        ["region.unova"] = ("Teselia", "Unova"),
        ["region.kalos"] = ("Kalos", "Kalos"),
        ["region.alola"] = ("Alola", "Alola"),
        ["pokedex.unsupported"] = (
            "La Pokédex solo está disponible para Negro/Blanco, Negro 2/Blanco 2 y los juegos de 3DS (generaciones 5, 6 y 7).",
            "The Pokédex is only available for Black/White, Black 2/White 2 and the 3DS games (generations 5, 6 and 7)."),
        ["pokedex.national"] = ("Pokédex Nacional", "National Pokédex"),
        ["pokedex.kalos-central"] = ("Kalos Central", "Central Kalos"),
        ["pokedex.kalos-coastal"] = ("Kalos Costera", "Coastal Kalos"),
        ["pokedex.kalos-mountain"] = ("Kalos Montañosa", "Mountain Kalos"),
        ["pokedex.updated-hoenn"] = ("Hoenn", "Hoenn"),
        ["pokedex.original-unova"] = ("Teselia", "Unova"),
        ["pokedex.updated-unova"] = ("Teselia", "Unova"),
        ["pokedex.original-alola"] = ("Alola", "Alola"),
        ["pokedex.original-melemele"] = ("Melemele", "Melemele"),
        ["pokedex.original-akala"] = ("Akala", "Akala"),
        ["pokedex.original-ulaula"] = ("Ula-Ula", "Ula'ula"),
        ["pokedex.original-poni"] = ("Poni", "Poni"),
        ["pokedex.updated-alola"] = ("Alola", "Alola"),
        ["pokedex.updated-melemele"] = ("Melemele", "Melemele"),
        ["pokedex.updated-akala"] = ("Akala", "Akala"),
        ["pokedex.updated-ulaula"] = ("Ula-Ula", "Ula'ula"),
        ["pokedex.updated-poni"] = ("Poni", "Poni"),

        // Server
        ["server.badRequest"] = ("Petición no válida.", "Invalid request."),
        ["server.unexpected"] = ("Error inesperado.", "Unexpected error."),
        ["server.forbiddenOrigin"] = ("Origen no permitido.", "Origin not allowed."),
        ["server.unknownRoute"] = ("Ruta desconocida.", "Unknown route."),
        ["server.noWeb"] = (
            "Poke Manager API en marcha. La interfaz web no está compilada: ejecuta `bun run build` en la carpeta web.",
            "Poke Manager API is running. The web UI is not built: run `bun run build` in the web folder."),
        ["server.sessionClosed"] = ("La partida no está abierta.", "The game is not open."),
        ["server.gameNotFound"] = ("No se encontró ninguna partida de '{0}' en Azahar.", "No game matching '{0}' was found in Azahar."),
        ["server.gameIdNotFound"] = ("No se encontró ninguna partida con id '{0}'.", "No game with id '{0}' was found."),
        ["server.azaharNotFound"] = ("No se encontró la carpeta de datos de Azahar en este equipo.", "Azahar's data folder was not found on this computer."),
        ["server.emulatorNotFound"] = ("No se encontró Azahar ni melonDS en este equipo.", "Neither Azahar nor melonDS was found on this computer."),
        ["language.unsupported"] = ("Idioma no admitido: '{0}'. Usa es o en.", "Unsupported language: '{0}'. Use es or en."),

        // CLI
        ["cli.help"] = (
            """
            Poke Manager — editor de partidas de Pokémon para Azahar y melonDS

            Uso: poke-manager <comando> [opciones]

              serve [--port 5177] [--no-browser] [--dev]
                                                        Abre el editor web en el navegador
                                                        (--dev: API + Vite con recarga en caliente, solo desde el repositorio)
              games                                     Lista las partidas de Pokémon detectadas
              doctor                                    Muestra las rutas de Azahar y melonDS detectadas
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
              --melonds-config <dir>  Carpeta de configuración de melonDS, con melonDS.toml (por defecto se detecta)
              --melonds-saves <dirs>  Carpetas extra con partidas .sav de melonDS (separadas por ; en Windows, : en el resto)
              --melonds-exe <ruta>  Ejecutable de melonDS (opcional, solo informativo)
              --data <dir>          Carpeta de datos de Poke Manager (backups, caché)
              --lang <es|en>        Idioma de los textos (por defecto es)

            [juego] es el id, la versión (US, UM, X, B2, W2...) o parte del nombre.
            Si solo hay una partida no hace falta indicarlo.
            """,
            """
            Poke Manager — Pokémon save editor for Azahar and melonDS

            Usage: poke-manager <command> [options]

              serve [--port 5177] [--no-browser] [--dev]
                                                        Open the web editor in the browser
                                                        (--dev: API + Vite with hot reload, only from the repository)
              games                                     List the detected Pokémon games
              doctor                                    Show the detected Azahar and melonDS paths
              backup create [game] [--label text]       Create a backup of the game
              backup list [game]                        List the backups
              backup restore <id> [--force]             Restore a backup (saves the current state first)
              backup delete <id>                        Delete a backup
              backup prune [game] [--keep 20]           Delete old automatic backups
              trade [game] [--source main|empty|backup:<id>] [--rom path] [--port 24872]
                    [--keep] [--no-room]                Launch two Azahar instances to trade

            Global options:
              --azahar-user <dir>   Azahar data folder (detected by default)
              --azahar-exe <path>   Azahar executable (detected by default)
              --melonds-config <dir>  melonDS config folder, with melonDS.toml (detected by default)
              --melonds-saves <dirs>  Extra folders with melonDS .sav saves (separated by ; on Windows, : elsewhere)
              --melonds-exe <path>  melonDS executable (optional, informative only)
              --data <dir>          Poke Manager data folder (backups, cache)
              --lang <es|en>        Language of the texts (default es)

            [game] is the id, the version (US, UM, X, B2, W2...) or part of the name.
            If there is only one game you can leave it out.
            """),
        ["cli.error"] = ("Error: {0}", "Error: {0}"),
        ["cli.seeHelp"] = ("Ejecuta `poke-manager help` para ver la ayuda.", "Run `poke-manager help` for help."),
        ["cli.unknownCommand"] = ("Comando desconocido: '{0}'.", "Unknown command: '{0}'."),
        ["cli.optionNeedsValue"] = ("A la opción --{0} le falta un valor.", "Option --{0} is missing a value."),
        ["cli.mustBeNumber"] = ("--{0} debe ser un número.", "--{0} must be a number."),
        ["cli.unknownOption"] = ("Opción desconocida: --{0}.", "Unknown option: --{0}."),
        ["cli.unexpectedArgument"] = ("Argumento inesperado: '{0}'.", "Unexpected argument: '{0}'."),
        ["cli.missing.backupAction"] = ("Falta la acción de backup (create, list, restore, delete, prune).", "Missing the backup action (create, list, restore, delete, prune)."),
        ["cli.missing.backupId"] = ("Falta el id del backup.", "Missing the backup id."),
        ["cli.unknownBackupAction"] = ("Acción de backup desconocida: '{0}'.", "Unknown backup action: '{0}'."),
        ["cli.serve.running"] = ("Poke Manager en marcha: {0}", "Poke Manager is running: {0}"),
        ["cli.serve.runningDev"] = (
            "Poke Manager en modo desarrollo: {0} (API en {1})",
            "Poke Manager in development mode: {0} (API at {1})"),
        ["cli.serve.viteEnded"] = (
            "El servidor de Vite terminó (código {0}). Si bun no está instalado, instálalo y ejecuta `bun install` en la carpeta web.",
            "The Vite server ended (code {0}). If bun is not installed, install it and run `bun install` in the web folder."),
        ["dev.outsideRepository"] = (
            "--dev solo funciona ejecutando poke-manager desde el repositorio (no se encontró la carpeta web).",
            "--dev only works when running poke-manager from the repository (the web folder was not found)."),
        ["dev.bunMissing"] = (
            "No se pudo lanzar bun para el servidor de desarrollo. Instala bun (https://bun.sh) y ejecuta `bun install` en la carpeta web.",
            "Could not launch bun for the development server. Install bun (https://bun.sh) and run `bun install` in the web folder."),
        ["cli.serve.noWeb"] = (
            "Aviso: la interfaz web no está compilada (ejecuta `bun run build` en la carpeta web). Solo está disponible la API.",
            "Warning: the web UI is not built (run `bun run build` in the web folder). Only the API is available."),
        ["cli.serve.stop"] = ("Pulsa Ctrl+C para detenerlo.", "Press Ctrl+C to stop it."),
        ["cli.browserFailed"] = ("No se pudo abrir el navegador. Abre {0} manualmente.", "Could not open the browser. Open {0} manually."),
        ["cli.games.none"] = ("No se encontró ninguna partida de Pokémon en Azahar.", "No Pokémon game was found in Azahar."),
        ["cli.games.valid"] = ("{0}  [{1}, gen {2}]", "{0}  [{1}, gen {2}]"),
        ["cli.games.invalid"] = ("{0}  [sin guardado válido]", "{0}  [no valid save]"),
        ["cli.games.id"] = ("  id:         {0}", "  id:         {0}"),
        ["cli.games.trainer"] = ("  entrenador: {0}   tiempo: {1}", "  trainer:    {0}   time: {1}"),
        ["cli.games.warning"] = ("  aviso:      {0}", "  warning:    {0}"),
        ["cli.games.saved"] = ("  guardado:   {0:yyyy-MM-dd HH:mm}", "  saved:      {0:yyyy-MM-dd HH:mm}"),
        ["cli.games.emulator"] = ("  emulador:   {0}", "  emulator:   {0}"),
        ["cli.games.file"] = ("  archivo:    {0}", "  file:       {0}"),
        ["cli.doctor.notFound"] = ("Azahar: no se encontró la carpeta de datos. Indícala con --azahar-user.", "Azahar: the data folder was not found. Provide it with --azahar-user."),
        ["cli.doctor.melonDsNotFound"] = (
            "melonDS: no se encontró su configuración. Indícala con --melonds-config o la carpeta de partidas con --melonds-saves.",
            "melonDS: its configuration was not found. Provide it with --melonds-config, or the saves folder with --melonds-saves."),
        ["cli.doctor.melonDs"] = ("melonDS", "melonDS"),
        ["cli.doctor.melonDsExeMissing"] = ("no encontrado (usa --melonds-exe)", "not found (use --melonds-exe)"),
        ["cli.doctor.saveDirs"] = ("Carpetas de partidas: {0}", "Save folders:      {0}"),
        ["cli.doctor.melonDsRunning"] = ("melonDS abierto:   {0}", "melonDS running:   {0}"),
        ["cli.doctor.melonDsGame"] = ("  {0} — {1} — {2}", "  {0} — {1} — {2}"),
        ["cli.doctor.userDir"] = ("Carpeta de datos:  {0}", "Data folder:       {0}"),
        ["cli.doctor.config"] = ("Configuración:     {0}{1}", "Configuration:     {0}{1}"),
        ["cli.doctor.configMissing"] = ("  (no existe)", "  (missing)"),
        ["cli.doctor.sd"] = ("Tarjeta SD:        {0}", "SD card:           {0}"),
        ["cli.doctor.nand"] = ("NAND:              {0}", "NAND:              {0}"),
        ["cli.doctor.exe"] = ("Ejecutable:        {0}", "Executable:        {0}"),
        ["cli.doctor.exeMissing"] = ("no encontrado (usa --azahar-exe)", "not found (use --azahar-exe)"),
        ["cli.doctor.room"] = ("Servidor de salas: {0}", "Room server:       {0}"),
        ["cli.doctor.roomMissing"] = ("no encontrado", "not found"),
        ["cli.doctor.gameDirs"] = ("Carpetas de juegos: {0}", "Game folders:      {0}"),
        ["cli.doctor.none"] = ("ninguna", "none"),
        ["cli.doctor.running"] = ("Azahar abierto:    {0}", "Azahar running:    {0}"),
        ["cli.doctor.yes"] = ("sí", "yes"),
        ["cli.doctor.no"] = ("no", "no"),
        ["cli.doctor.dataDir"] = ("Datos de Poke Manager: {0}", "Poke Manager data: {0}"),
        ["cli.doctor.gamesCount"] = ("Partidas detectadas: {0}", "Games detected: {0}"),
        ["cli.doctor.game"] = ("  {0} — {1} — ROM: {2}", "  {0} — {1} — ROM: {2}"),
        ["cli.doctor.noValidSave"] = ("sin guardado válido", "no valid save"),
        ["cli.doctor.romMissing"] = ("no encontrada", "not found"),
        ["cli.backup.created"] = ("Backup creado: {0}  ({1}, {2}, {3})", "Backup created: {0}  ({1}, {2}, {3})"),
        ["cli.backup.none"] = ("No hay backups.", "There are no backups."),
        ["cli.backup.restoreAzahar"] = ("Azahar está abierto. Ciérralo antes de restaurar (o usa --force).", "Azahar is running. Close it before restoring (or use --force)."),
        ["cli.backup.restoreMelonDs"] = ("melonDS está abierto. Ciérralo antes de restaurar (o usa --force).", "melonDS is running. Close it before restoring (or use --force)."),
        ["cli.backup.restored"] = ("Restaurado {0} ({1}, {2}).", "Restored {0} ({1}, {2})."),
        ["cli.backup.previousState"] = ("El estado anterior quedó guardado como {0}.", "The previous state was saved as {0}."),
        ["cli.backup.deleted"] = ("Backup {0} borrado.", "Backup {0} deleted."),
        ["cli.backup.pruned"] = (
            "Backups automáticos borrados: {0} (se conservan los {1} más recientes por juego y todos los manuales).",
            "Automatic backups deleted: {0} (the {1} most recent per game and all manual ones are kept)."),
        ["cli.azaharNotFound"] = ("No se encontró la carpeta de datos de Azahar. Indícala con --azahar-user.", "Azahar's data folder was not found. Provide it with --azahar-user."),
        ["cli.emulatorNotFound"] = (
            "No se encontró Azahar ni melonDS. Indica la carpeta de Azahar con --azahar-user, o la de melonDS con --melonds-config o --melonds-saves.",
            "Neither Azahar nor melonDS was found. Provide Azahar's folder with --azahar-user, or melonDS's with --melonds-config or --melonds-saves."),
        ["cli.gameNoMatch"] = (
            "No se encontró ninguna partida que coincida con '{0}'. Usa `poke-manager games` para verlas.",
            "No game matches '{0}'. Use `poke-manager games` to list them."),
        ["cli.noGames"] = ("No se encontró ninguna partida de Pokémon en Azahar.", "No Pokémon game was found in Azahar."),
        ["cli.severalGames"] = ("Hay varias partidas ({0}). Indica cuál.", "There are several games ({0}). Say which one."),
        ["cli.trade.noExe"] = ("No se encontró el ejecutable de Azahar. Indícalo con --azahar-exe.", "Azahar's executable was not found. Provide it with --azahar-exe."),
        ["cli.trade.running"] = ("Azahar ya está abierto. Ciérralo antes de iniciar un intercambio.", "Azahar is already running. Close it before starting a trade."),
        ["cli.trade.noRom"] = ("No existe el ROM indicado: {0}", "The given ROM does not exist: {0}"),
        ["cli.trade.safetyBackup"] = ("Backup de seguridad creado: {0}", "Safety backup created: {0}"),
        ["cli.trade.preparing"] = ("Preparando la instancia desechable...", "Preparing the disposable instance..."),
        ["cli.trade.noRoomExe"] = (
            "Aviso: no se encontró azahar-room. Crea la sala desde la instancia principal (Multijugador → Crear sala).",
            "Warning: azahar-room was not found. Create the room from the main instance (Multiplayer → Create room)."),
        ["cli.trade.roomFailed"] = (
            "Aviso: la sala local no arrancó (¿puerto {0} ocupado?). Crea la sala desde la instancia principal.",
            "Warning: the local room did not start (is port {0} busy?). Create the room from the main instance."),
        ["cli.trade.roomOn"] = ("Sala local en 127.0.0.1:{0}", "Local room on 127.0.0.1:{0}"),
        ["cli.trade.launchFailed"] = ("No se pudo lanzar Azahar.", "Could not launch Azahar."),
        ["cli.trade.twoWindows"] = ("Dos ventanas de Azahar abiertas:", "Two Azahar windows are open:"),
        ["cli.trade.mainWindow"] = ("  · Principal  → tu partida real ({0}, {1})", "  · Main       → your real game ({0}, {1})"),
        ["cli.trade.disposableWindow"] = ("  · Desechable → {0}; se borra al terminar", "  · Disposable → {0}; deleted when finished"),
        ["cli.trade.romMissing"] = (
            "No se encontró el ROM en las carpetas de juegos: abre el juego a mano en ambas ventanas (o usa --rom).",
            "The ROM was not found in the game folders: open the game by hand in both windows (or use --rom)."),
        ["cli.trade.connect"] = ("En cada ventana: Multijugador → Conexión directa a sala (Ctrl+Shift).", "In each window: Multiplayer → Direct connect to room (Ctrl+Shift)."),
        ["cli.trade.prefilled"] = (
            "La dirección 127.0.0.1 y el puerto {0} ya están rellenados. Pon un apodo distinto en cada ventana (por ejemplo \"{1}\" y \"{2}\"): la sala rechaza apodos repetidos.",
            "The address 127.0.0.1 and port {0} are already filled in. Use a different nickname in each window (for example \"{1}\" and \"{2}\"): the room rejects repeated nicknames."),
        ["cli.trade.thenTrade"] = (
            "Después intercambia dentro del juego por conexión local (Festi Plaza / PSS → Intercambio).",
            "Then trade inside the game over local connection (Festival Plaza / PSS → Trade)."),
        ["cli.trade.consoleId"] = (
            "Aviso: no se pudo cambiar el ID de consola de la instancia desechable. Si la sala la rechaza, usa en ella Emulación → Configurar → Sistema → Regenerar ID de consola.",
            "Warning: the disposable instance's console ID could not be changed. If the room rejects it, use Emulation → Configure → System → Regenerate Console ID in it."),
        ["cli.trade.finish"] = (
            "Guarda en el juego y cierra las dos ventanas para terminar. Ctrl+C cierra la desechable y la sala.",
            "Save in the game and close both windows to finish. Ctrl+C closes the disposable one and the room."),
        ["cli.trade.cancelled"] = ("Cancelado: cerrando la instancia desechable.", "Cancelled: closing the disposable instance."),
        ["cli.trade.kept"] = ("Instancia desechable conservada en: {0}", "Disposable instance kept at: {0}"),
        ["cli.trade.cleaned"] = ("Instancia desechable borrada.", "Disposable instance deleted."),
        ["cli.trade.cleanFailed"] = (
            "No se pudo borrar del todo la instancia desechable ({0}). Bórrala a mano: {1}",
            "The disposable instance could not be fully deleted ({0}). Delete it by hand: {1}"),
        ["cli.trade.restoreHint"] = ("Si algo salió mal, restaura con: poke-manager backup restore {0}", "If something went wrong, restore with: poke-manager backup restore {0}"),
        ["cli.trade.sourceMain"] = ("copia de tu partida actual", "copy of your current game"),
        ["cli.trade.sourceBackup"] = ("copia del backup {0}", "copy of backup {0}"),
        ["cli.trade.sourceEmpty"] = ("partida nueva (sin guardado)", "new game (no save)"),
    };
}
