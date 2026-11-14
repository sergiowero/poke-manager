# Poke Manager

Editor de partidas de Pokémon para el emulador [Azahar](https://azahar-emu.org), basado en
[PKHeX.Core](https://github.com/kwsch/PKHeX). Funciona en Windows, macOS y Linux.

- **Editor web** (servidor local + navegador): cajas y equipo con sprite y nombre de cada Pokémon,
  edición completa (especie, forma, nivel, naturaleza, habilidad, objeto, IVs/EVs, movimientos, origen),
  chequeo de legalidad, importar/exportar `.pk*`, entrenador y mochila.
- **Ayuda contextual**: cada Pokémon, movimiento, objeto y habilidad enlaza a su ficha de
  [Dittobase](https://www.dittobase.com) para el juego de la partida abierta.
- **CLI**: backups y restauración de partidas, y lanzamiento de dos instancias de Azahar para
  intercambiar contigo mismo (una principal y una desechable).
- Detecta cualquier juego de Pokémon con partida en Azahar que PKHeX reconozca (X/Y, ROSA, Sol/Luna,
  Ultrasol/Ultraluna, Consola Virtual, hacks de ROM).

## Requisitos

- [.NET SDK 10](https://dotnet.microsoft.com/download)
- [bun](https://bun.sh) (solo para compilar la interfaz web)

## Compilar y ejecutar

```bash
cd web && bun install && bun run build && cd ..
dotnet run --project src/PokeManager.Cli -- serve
```

`serve` abre `http://localhost:5177` en el navegador. Los cambios quedan en memoria hasta pulsar
**Guardar partida**; al guardar se hace antes un backup automático. Cierra Azahar antes de guardar.

Ejecutable autónomo (cambia el identificador por `linux-x64`, `osx-arm64` u `osx-x64`):

```bash
dotnet publish src/PokeManager.Cli -c Release -r win-x64 --self-contained -o publish/win-x64
```

## CLI

```
poke-manager serve [--port 5177] [--no-browser]
poke-manager games
poke-manager doctor
poke-manager backup create [juego] [--label texto]
poke-manager backup list [juego]
poke-manager backup restore <id> [--force]
poke-manager backup delete <id>
poke-manager backup prune [juego] [--keep 20]
poke-manager trade [juego] [--source main|empty|backup:<id>] [--rom ruta] [--port 24872] [--keep] [--no-room]
```

`[juego]` es el id de título, la versión (`US`, `AS`, `X`…) o parte del nombre. Opciones globales:
`--azahar-user`, `--azahar-exe`, `--data`, `--lang`.

### Intercambios contigo mismo

`poke-manager trade US` hace un backup, prepara un perfil de Azahar desechable con una copia de la
partida (o `--source empty` / `--source backup:<id>`), arranca una sala local y abre dos ventanas:
la principal con tu partida real y la desechable. En cada ventana: **Multijugador → Conexión directa
a sala** (dirección y puerto ya rellenados; usa un apodo distinto en cada una) y después intercambia
dentro del juego. Al cerrar ambas ventanas el perfil desechable se borra.

El perfil desechable se aísla así: en Windows, una copia del programa con una carpeta `user` al lado
(modo portable de Azahar); en Linux y macOS, mediante las variables `XDG_DATA_HOME`/`XDG_CONFIG_HOME`.

## Notas

- Si un juego aparece como "sin guardado válido", el archivo existe pero el juego aún no ha guardado
  en él: guarda dentro del juego y vuelve a abrir.
- El chequeo de legalidad es el de PKHeX para el juego original; en hacks de ROM puede marcar como
  no legal algo que el hack sí permite.
- Los sprites se descargan la primera vez (Pokémon Showdown y PokeAPI) y quedan en caché local.
- Datos de la aplicación (backups, caché): `%LOCALAPPDATA%\poke-manager`,
  `~/Library/Application Support/poke-manager` o `~/.local/share/poke-manager`.

## Desarrollo

```bash
dotnet test                                   # tests de Core y de la API
dotnet run --project src/PokeManager.Cli -- serve --no-browser   # API en :5177
cd web && bun run dev                         # interfaz con recarga en caliente
```

Estructura: `src/PokeManager.Core` (Azahar, PKHeX, backups, trades), `src/PokeManager.Server`
(API HTTP), `src/PokeManager.Cli` (ejecutable), `web` (React + Vite), `tests`.
