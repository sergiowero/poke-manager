# Poke Manager

Editor de partidas de Pokémon para los emuladores [Azahar](https://azahar-emu.org) (3DS) y
[melonDS](https://melonds.kuribo64.net) (DS), construido sobre
[PKHeX.Core](https://github.com/kwsch/PKHeX). Incluye una interfaz web local, una API HTTP y una
herramienta de línea de comandos para backups e intercambios contigo mismo.

Funciona en Windows, macOS y Linux.

![.NET 10](https://img.shields.io/badge/.NET-10-512BD4)
![React 18](https://img.shields.io/badge/React-18-61DAFB)
![PKHeX.Core](https://img.shields.io/badge/PKHeX.Core-26.10.18-E3350D)

## Contenido

- [Características](#características)
- [Juegos compatibles](#juegos-compatibles)
- [Requisitos](#requisitos)
- [melonDS](#melonds)
- [Inicio rápido](#inicio-rápido)
- [Editor web](#editor-web)
- [Idioma](#idioma)
- [Pokédex nacional y regional](#pokédex-nacional-y-regional)
- [Línea de comandos](#línea-de-comandos)
- [Intercambios contigo mismo](#intercambios-contigo-mismo)
- [Servidor MCP](#servidor-mcp)
- [Seguridad de tus partidas](#seguridad-de-tus-partidas)
- [Limitaciones conocidas](#limitaciones-conocidas)
- [Arquitectura](#arquitectura)
- [Desarrollo](#desarrollo)
- [Licencia](#licencia)
- [Créditos y aviso legal](#créditos-y-aviso-legal)

## Características

| Área | Qué ofrece |
| --- | --- |
| **Cajas y equipo** | Cada hueco muestra sprite, nombre de especie, mote, nivel, género, objeto equipado y avisos de shiny o legalidad. Arrastrar mueve o intercambia; con Alt al soltar, clona. Cada hueco ocupado (que no sea un huevo) tiene un botón para **copiar el nombre** al portapapeles: la especie en el idioma activo más « · forma» si tiene una forma con nombre (nunca el mote); no selecciona ni mueve el hueco. |
| **Editor de Pokémon** | Especie, forma, mote, nivel, naturaleza, habilidad, objeto, género, shiny, amistad, familia evolutiva (en la pestaña principal, con el Pokémon actual resaltado y el nivel al que evoluciona cada miembro, si lo hay), IVs, EVs (con una fila final **Total** que suma las estadísticas base y las estadísticas calculadas del Pokémon guardado, sin cambiar al editar IVs o EVs hasta aplicar), movimientos con su categoría, potencia y precisión, su daño estimado «mín–máx PS» (fórmula oficial con el nivel, las estadísticas y los tipos del Pokémon, STAB incluido, contra un defensor de referencia con Defensa y Defensa Esp. 50, 100, 150 o 200 que eliges en un selector; los movimientos de estado muestran «—») y Más PP, movimientos por nivel y MT/MO aprendibles (también con categoría, potencia y precisión) con botón para equiparlos y filtros por tipo y categoría (varias selecciones, solo con los tipos y categorías que existen en esos movimientos), movimientos recordables, entrenador original, Poké Ball, lugar, nivel y fecha de encuentro, juego e idioma de origen. |
| **Creación** | Elegir una especie en un hueco vacío genera un Pokémon a partir de un encuentro real del juego cuando PKHeX puede encontrar uno. |
| **Idiomas** | Toda la interfaz, los mensajes de la API y el CLI están en español e inglés. Un selector en la cabecera cambia el idioma al instante. Los movimientos y los objetos se muestran siempre en los dos idiomas: «Placaje (Tackle)» en español y «Tackle (Placaje)» en inglés. |
| **Legalidad** | Informe de PKHeX por Pokémon, en el idioma activo. |
| **Importar y exportar** | Archivos `.pk*`, con conversión entre generaciones cuando PKHeX la permite. |
| **Combate** | Pestaña de solo lectura: busca una especie por nombre (sin distinguir mayúsculas ni acentos), mira su sprite, tipos y estadísticas base, elige el nivel (1-100) para ver el rango mínimo-máximo de cada estadística y, si tiene varias formas, cambia de forma (el selector queda justo debajo del de nivel). Cada sección se muestra en su propia caja, de dos en dos: datos del Pokémon junto a debilidades y fortalezas, estadísticas junto a la familia evolutiva y, al final y a todo el ancho, el ranking de tu equipo (en pantallas estrechas las cajas se apilan en una columna). Muestra su familia evolutiva completa (pre-evoluciones y todas las ramas, como las de Eevee) agrupada por etapas, con la especie actual resaltada y el nivel al que evoluciona cada miembro cuando depende de un nivel; pulsa un miembro para consultarlo conservando el nivel. Ordena tu equipo de mejor a peor contra ella (primero los favorables, luego los igualados y al final los desfavorables, y dentro de cada grupo por puntuación) con flechas de color (▲ verde favorable, ► amarilla igualado, ▼ roja desfavorable) según los tipos y los movimientos de daño de cada Pokémon (potencia × STAB × efectividad). Un pill rojo «Recibe ×N» avisa de que los tipos de la especie le hacen ×2 o ×4 de daño, y un pill verde «Pega ×N» de que su mejor movimiento le pega ×2 o ×4 a la especie. Junto al mejor movimiento de cada Pokémon se muestran su tipo, categoría, potencia y precisión y su daño estimado «mín–máx PS» contra la especie buscada a su nivel (con el nivel y las estadísticas reales del Pokémon, STAB y efectividad ×2, ×4, ×0,5…; el mínimo usa la Defensa máxima de la especie y el máximo la mínima). Junto al nombre de la especie buscada y en cada fila del ranking hay un botón para **copiar el nombre** (especie y, si la tiene, « · forma», nunca el mote). Nunca modifica la partida. |
| **Pokédex** | Pestaña de solo lectura con las especies del juego de la partida abierta. Se ordena por el Pokédex regional principal del juego (Teselia en Negro/Blanco y Negro 2/Blanco 2, Kalos Central en X/Y, Hoenn en Rubí Omega/Zafiro Alfa, Alola en Sol/Luna y Ultrasol/Ultraluna) o por el nacional con un selector (ver [Pokédex nacional y regional](#pokédex-nacional-y-regional)). Cada entrada muestra su número, sprite, nombre, iconos de tipo y un resumen de cómo conseguirla (salvaje, regalo, intercambio, cría, evolución, exclusivo de versión, solo evento o no disponible). Filtros por nombre (sin distinguir mayúsculas ni acentos), por tipo (la especie debe tener todos los tipos elegidos) y por región de origen, que se combinan entre sí; hay dos vistas, **Tarjetas** y **Lista**. Al pulsar una entrada (o Enter) se abre su ficha, con **Volver** que conserva filtros, búsqueda, numeración y vista: sprite, nombre con un botón para **copiar el nombre** (especie y, si la tiene, « · forma» de la forma mostrada), tipos, descripción del juego, región de origen, número nacional y el número en cada Pokédex regional del juego que la incluye, **selector de nivel** (deslizador y número, de 1 a 100, que empieza en 50 y se conserva entre fichas) con las estadísticas base y el mínimo y máximo de cada una a ese nivel, calculados como en Combate, **selector de forma** cuando la especie tiene varias (megaevoluciones, formas regionales…) que cambia sprite, nombre de la forma, tipos, estadísticas, rangos, miembro resaltado de la familia y recomendación sin cambiar la dirección ni el historial (la descripción y cómo conseguirla son los de la especie), sus **debilidades y fortalezas** según los tipos de la forma mostrada (los mismos grupos que en Combate: ×4 y ×2 como debilidades; ×0,5, ×0,25 y ×0 como fortalezas) que, junto con las estadísticas, forman una columna en la misma fila que el recuadro de datos y descripción en pantallas anchas (por debajo de 800 px todo se apila en una sola columna: datos, estadísticas, debilidades y fortalezas, familia, cómo conseguirla y recomendación), su **familia evolutiva** (por etapas, con la especie resaltada, cada miembro presente en el Pokédex del juego pulsable para abrir su ficha y, bajo cada evolución, cómo evoluciona su preevolución: nivel, objeto, intercambio, amistad de día o de noche, movimiento conocido, lugar, versión y demás métodos; si un miembro se alcanza de varias formas, las lista todas; un método sin texto propio se muestra como «Condición especial») y **cómo conseguirla en esa versión** (ambas secciones comparten fila en pantallas anchas y se apilan por debajo de 800 px): lugares y niveles de los encuentros salvajes, regalos o encuentros estáticos e intercambios dentro del juego, cría, evolución (de qué especie), «Intercambio desde Pokémon Y» cuando solo está en la otra versión, «Solo por evento» o «No se puede conseguir». También una **recomendación** (rol, naturaleza, reparto de EVs y hasta cuatro movimientos que aprende en ese juego), siempre indicada como sugerencia automática. Nunca modifica la partida. |
| **Entrenador** | Nombre, género, ID e ID secreto, dinero y tiempo jugado. |
| **Mochila** | Edición por bolsillos con icono y nombre de cada objeto, con filtro por nombre (sin distinguir mayúsculas ni acentos); solo admite los objetos válidos de cada bolsillo y respeta las cantidades máximas. |
| **Ayuda contextual** | Cada Pokémon, movimiento, objeto y habilidad enlaza a su ficha de [Dittobase](https://www.dittobase.com) para el juego de la partida abierta. Además, al pasar el ratón por el nombre de un movimiento, objeto o habilidad aparece su descripción del juego (en el idioma activo) como tooltip; el enlace de Dittobase conserva su URL y su tooltip empieza por esa descripción. |
| **Backups** | Manuales desde la web o el CLI, y automáticos antes de cada guardado, restauración e intercambio. Cada backup se puede **exportar** a un archivo `.zip` y ese archivo se puede **importar** en otra máquina (ver [Compartir backups entre máquinas](#compartir-backups-entre-máquinas)). |
| **Intercambios** | Un comando abre dos instancias de Azahar, la principal y una desechable, unidas por una sala local. |

## Juegos compatibles

Poke Manager recorre la tarjeta SD emulada de Azahar y las carpetas de partidas de melonDS, y abre
cualquier partida que PKHeX reconozca, sin una lista fija de títulos. Esto cubre:

- Pokémon Negro / Blanco y Negro 2 / Blanco 2 (melonDS)
- Pokémon X / Y
- Pokémon Rubí Omega / Zafiro Alfa
- Pokémon Sol / Luna
- Pokémon Ultrasol / Ultraluna
- Títulos de Consola Virtual (Gen 1 y 2)
- Hacks de ROM basados en los anteriores

## Requisitos

- [.NET SDK 10](https://dotnet.microsoft.com/download)
- [bun](https://bun.sh), solo para compilar la interfaz web
- [Azahar](https://azahar-emu.org) o [melonDS](https://melonds.kuribo64.net) con al menos una partida
  guardada dentro del juego

## melonDS

melonDS no tiene una carpeta de partidas propia: guarda cada partida como `<nombre de la ROM>.sav`
junto a la ROM, o en la carpeta del ajuste **Save file path** si está configurado. Poke Manager lee la
configuración de melonDS (`melonDS.toml` en 1.0 o superior, `melonDS.ini` en 0.9.x) y busca archivos
`.sav` en:

1. La carpeta de **Save file path**, si está configurada (melonDS no guarda en ningún otro sitio).
2. Si no, la última carpeta de ROMs abierta y las carpetas de las ROMs recientes.
3. Las carpetas que indiques con `--melonds-saves` (o la variable `POKE_MANAGER_MELONDS_SAVES`).

La configuración se busca en `<carpeta de melonDS>/portable/` (modo portable), en `%APPDATA%\melonDS`
(Windows), `~/Library/Preferences/melonDS` (macOS) o `~/.config/melonDS` (Linux, también Flatpak).
Se puede forzar con `--melonds-config <dir>` o `POKE_MANAGER_MELONDS_CONFIG`.

Para cada partida de melonDS:

- El id es un hash de 16 dígitos de la ruta del `.sav`. Si mueves el archivo, la partida tiene otro id y
  sus backups anteriores quedan con el id antiguo.
- Los backups copian solo el `.sav` (no la carpeta, que también tiene ROMs) y restaurar solo
  reemplaza ese archivo.
- Guardar y restaurar se rechazan mientras melonDS está abierto, porque melonDS tiene la partida en
  memoria y la reescribe al guardar dentro del juego.
- Los guardados de las instancias extra de melonDS (`juego.sav.2`…) se ignoran.
- Los intercambios (`trade`) son solo para Azahar.

## Inicio rápido

```bash
git clone https://github.com/sergiowero/poke-manager.git
cd poke-manager

# Compilar la interfaz web
cd web && bun install && bun run build && cd ..

# Arrancar el editor
dotnet run --project src/PokeManager.Cli -- serve
```

`serve` levanta el servidor en `http://localhost:5177` y abre el navegador.

### Ejecutable autónomo

Para generar un ejecutable que no necesita .NET instalado:

```bash
dotnet publish src/PokeManager.Cli -c Release -r win-x64 --self-contained -o publish/win-x64
```

Sustituye `win-x64` por `linux-x64`, `osx-arm64` u `osx-x64` según la plataforma. Compila antes la
interfaz web para que quede incluida junto al ejecutable.

## Editor web

1. Elige una partida de la lista.
2. Selecciona un Pokémon o un hueco vacío en **Cajas** para editarlo en el panel lateral.
3. Pulsa **Aplicar cambios** en cada Pokémon, bolsillo o ficha de entrenador que edites.
4. Pulsa **Guardar partida** para escribir todo en el archivo.

Los cambios viven en memoria hasta el paso 4. **Descartar** recarga la partida desde el disco.

Cada vista tiene su propia dirección (`/boxes`, `/pokedex`, `/battle`, `/trainer`, `/inventory`, `/backups`) y
cada especie de la Pokédex la suya (`/pokedex/25`), así que el botón **Atrás** del navegador vuelve a la vista o
a la lista anteriores, y recargar la página o abrir un enlace directo mantiene la vista.

## Idioma

El selector **Español / English** de la cabecera cambia el idioma de la interfaz, de los nombres del
juego (especies, habilidades, naturalezas, tipos, lugares, juegos, bolsillos, informe de legalidad) y
de los mensajes de error de la API. El cambio se aplica sin recargar la página y sin reabrir la
partida: los cambios sin guardar se conservan.

- **Movimientos y objetos** salen siempre con los dos nombres, el del idioma activo primero:
  `Tackle (Placaje)` con el idioma en inglés y `Placaje (Tackle)` con el idioma en español. Si el
  nombre es igual en los dos idiomas se muestra una sola vez (`Surf`). Los buscadores y las listas
  desplegables encuentran el término en cualquiera de los dos idiomas.
- El idioma elegido se guarda en `settings.json` dentro de la carpeta de datos y se conserva al
  reiniciar el servidor. Si arrancas `serve` con `--lang`, ese valor manda al arrancar.
- La API lo expone en `GET /api/status` (campo `language`) y lo cambia con `PUT /api/language`
  (`{"language": "en"}`); un idioma que no sea `es` o `en` devuelve `400`.
- Los enlaces a Dittobase y los sprites no dependen del idioma.

## Pokédex nacional y regional

- **Pokédex nacional.** Es la numeración común a todos los juegos: el número de una especie es el mismo en
  cualquier título (1 Bulbasaur … 809 Melmetal) y ordena todas las especies, sea cual sea el juego. Con el
  modo nacional se listan todas las especies que existen en el juego de la partida abierta, por ese número.
- **Pokédex regional.** Cada juego tiene además su propia numeración de un subconjunto de especies:
  Kalos Central, Costera y Montañosa en X/Y, Hoenn en Rubí Omega/Zafiro Alfa, y Alola y las de sus cuatro
  islas (Melemele, Akala, Ula-Ula y Poni) en Sol/Luna y Ultrasol/Ultraluna. La ficha de una especie muestra
  su número en cada una de las que la incluyen. El modo regional ordena por el principal de cada juego; las
  especies del juego que ese Pokédex no incluye van al final, por número nacional y con «—» como número.
- **Región de origen.** Es la región donde debutó la especie, calculada solo con su número nacional
  (1-151 Kanto, 152-251 Johto, 252-386 Hoenn, 387-493 Sinnoh, 494-649 Teselia, 650-721 Kalos, 722-809 Alola).
- **De dónde sale cada dato.** Los encuentros (salvajes, regalos o estáticos, intercambios dentro del juego,
  huevos y regalos misteriosos) salen de la base de datos de encuentros de PKHeX para la versión exacta de
  la partida; los nombres de los lugares, de PKHeX, en el idioma activo. Una especie con algún encuentro en
  esa versión nunca se marca como intercambio desde la otra versión; «Solo evento» es solo para las que
  únicamente tienen regalos misteriosos, y «No disponible» para las que no se pueden conseguir de ninguna
  forma en el juego (por ejemplo, las que solo llegarían con una transferencia). Las descripciones y los
  números de los Pokédex regionales no están en PKHeX.Core: salen de otra tabla embebida (`species.tsv`,
  textos del juego en español e inglés de PokeAPI, CC0, generada con `tools/generate_species.py`; si falta
  el texto en un idioma se usa el del otro). La recomendación es una heurística sencilla, no un análisis
  competitivo: favorece el mayor entre Ataque y Ataque Especial (naturaleza Firme o Modesta), reparte 252 EVs
  en esa estadística y 252 en Velocidad (o en PS si es lenta), y propone los movimientos de daño más fuertes
  de esa categoría que aprende en el juego, con los de su mismo tipo (STAB) primero.

## Línea de comandos

```
poke-manager serve [--port 5177] [--no-browser] [--dev]
poke-manager games
poke-manager doctor
poke-manager backup create [juego] [--label texto]
poke-manager backup list [juego]
poke-manager backup restore <id> [--force]
poke-manager backup delete <id>
poke-manager backup prune [juego] [--keep 20]
poke-manager trade [juego] [--source main|empty|backup:<id>] [--rom ruta] [--port 24872] [--keep] [--no-room]
```

| Comando | Descripción |
| --- | --- |
| `serve` | Arranca el editor web. Con `--dev` (solo desde el repositorio) arranca también Vite con recarga en caliente; ver [Desarrollo](#desarrollo). |
| `games` | Lista las partidas detectadas, con entrenador, tiempo jugado y ruta. |
| `doctor` | Muestra las rutas de Azahar y melonDS detectadas, el ROM asociado a cada partida de Azahar y las partidas de melonDS. |
| `backup create` | Copia la partida tal como está en disco. |
| `backup restore` | Restaura un backup; antes guarda el estado actual como otro backup. |
| `backup prune` | Borra backups automáticos antiguos. Los manuales y los importados nunca se borran. |
| `trade` | Lanza dos instancias de Azahar para intercambiar. |

`[juego]` acepta el id, la versión (`US`, `AS`, `X`, `B2`, `W2`…) o parte del nombre. Si solo hay una
partida, se puede omitir.

### Opciones globales

| Opción | Descripción |
| --- | --- |
| `--azahar-user <dir>` | Carpeta de datos de Azahar. Por defecto se detecta. |
| `--azahar-exe <ruta>` | Ejecutable de Azahar. Por defecto se detecta. |
| `--melonds-config <dir>` | Carpeta de configuración de melonDS (donde está `melonDS.toml`). Por defecto se detecta. |
| `--melonds-saves <dirs>` | Carpetas extra con partidas `.sav` de melonDS, separadas por `;` en Windows y `:` en el resto. |
| `--melonds-exe <ruta>` | Ejecutable de melonDS. Opcional; solo se muestra en `doctor`. |
| `--data <dir>` | Carpeta de datos de Poke Manager (backups y caché). |
| `--lang <es\|en>` | Idioma de la ayuda, las salidas y los errores del CLI, y de los nombres del juego. Solo admite `es` y `en`; cualquier otro valor usa `es`. Por defecto `es`. |

## Intercambios contigo mismo

```bash
poke-manager trade US
```

El comando:

1. Hace un backup de la partida.
2. Prepara un perfil de Azahar desechable con el guardado elegido en `--source`:
   - `main`: una copia de tu partida actual (por defecto).
   - `backup:<id>`: el contenido de un backup.
   - `empty`: sin guardado, para empezar una partida nueva.
3. Arranca una sala local con `azahar-room`.
4. Abre dos ventanas con el mismo juego: la principal, con tu partida real, y la desechable.

En cada ventana, entra en **Multijugador → Conexión directa a sala**. La dirección y el puerto ya
están rellenados; escribe un apodo distinto en cada una, porque la sala rechaza apodos repetidos.
Después intercambia dentro del juego por conexión local.

Al cerrar las dos ventanas, la sala se detiene y el perfil desechable se borra. Usa `--keep` para
conservarlo.

El perfil desechable queda aislado del principal de esta forma:

| Sistema | Mecanismo |
| --- | --- |
| Windows | Copia del programa con una carpeta `user` al lado (modo portable de Azahar). |
| Linux y macOS | Variables `XDG_DATA_HOME`, `XDG_CONFIG_HOME` y `XDG_CACHE_HOME` apuntando al perfil temporal. |

El perfil recibe además un ID de consola nuevo, porque la sala no admite dos miembros con el mismo.

## Compartir backups entre máquinas

Para llevar una partida de un ordenador a otro, en la pantalla **Backups**:

1. En la máquina de origen, pulsa **Exportar** en la fila del backup: se descarga un archivo
   `poke-manager-backup-<id>.zip` con el `manifest.json`, la carpeta `data/` y, si el backup la tiene, `extdata/`.
2. En la máquina de destino, elige ese `.zip` en el panel de importación, escribe un **nombre** para
   identificarlo (si lo dejas vacío se usa el nombre del archivo sin `.zip`) y pulsa **Importar**.
3. El backup aparece en la lista como una entrada nueva de tipo **Importado**, con ese nombre, y se
   restaura como cualquier otro (antes se crea el backup de seguridad habitual).

Reglas:

- Importar nunca sobrescribe un backup existente: cada importación crea un backup nuevo, aunque sea el mismo archivo.
- Solo se aceptan archivos exportados por Poke Manager del **mismo juego** que el de la pantalla; un `.zip`
  que no lo sea, esté corrupto (la partida no coincide con su SHA-256), vacío, contenga rutas que salgan de
  la carpeta del backup o supere los 64 MB se rechaza con un mensaje y no deja nada en la carpeta de backups.
- Los backups importados, igual que los manuales, nunca se borran con `backup prune`.
- Exportar no modifica el backup ni la partida.

La API lo expone como `GET /api/backups/{id}/export` (`application/zip`) y
`POST /api/backups/import?titleId=<juego>&label=<nombre>` con el `.zip` como cuerpo de la petición.

## Servidor MCP

`serve` expone también un servidor [MCP](https://modelcontextprotocol.io) en `http://localhost:5177/mcp`
(transporte *streamable HTTP*, en el mismo puerto que la web), para que un asistente de IA gestione tus
partidas. Comparte las partidas abiertas con la web: lo que haga la IA se ve en la interfaz sin reabrir
la partida, y al revés. Igual que la API, solo escucha en `localhost` y rechaza peticiones con un
`Origin` de otro sitio.

Para registrarlo en un cliente MCP, arranca `poke-manager serve` y añade la URL. Por ejemplo, en Claude Code:

```bash
claude mcp add --transport http poke-manager http://localhost:5177/mcp
```

O en la configuración JSON de clientes que admiten servidores HTTP:

```json
{ "mcpServers": { "poke-manager": { "type": "http", "url": "http://localhost:5177/mcp" } } }
```

Si arrancas con `--port`, cambia el puerto de la URL.

| Herramienta | Qué hace |
| --- | --- |
| `list_games` | Partidas encontradas en Azahar y melonDS (cada una con su `emulator`), con `open`, `dirty` (cambios sin guardar) y número de backups. |
| `open_game` | Abre (selecciona) una partida; si ya estaba abierta la reutiliza, salvo con `reload`. |
| `azahar_status` | Si Azahar y melonDS están instalados y abiertos, sus ejecutables y carpetas (lo mismo que `GET /api/status`). |
| `list_boxes`, `get_box`, `get_party`, `get_pokemon` | Cajas, contenido de una caja, equipo y detalle de un Pokémon. |
| `move_pokemon`, `clone_pokemon`, `delete_pokemon` | Mueve (o intercambia si el destino está ocupado), clona o libera, entre cajas y equipo. |
| `export_pokemon`, `import_pokemon` | Exporta un Pokémon a `.pk*` en base64 e importa uno en un hueco. |
| `get_recommended_build`, `equip_recommended_build` | Build recomendada (rol, naturaleza, EVs y hasta 4 movimientos, la misma de la Pokédex) de un Pokémon o especie, y aplicarla a un Pokémon. |
| `create_backup`, `list_backups`, `export_backup`, `import_backup`, `restore_backup`, `delete_backup` | Backups: crear (manual, con etiqueta), listar, exportar/importar el `.zip` en base64, restaurar y borrar. |
| `save_game`, `discard_changes` | Guarda la partida en disco (con backup previo) o descarta los cambios recargándola. |

Los huecos se indican con `kind` (`box` o `party`), `box` y `slot`, empezando en 0. Las herramientas no
abren partidas por su cuenta: sin `open_game` responden con el error «La partida no está abierta». Los
cambios quedan en memoria hasta `save_game`, que se niega mientras el emulador de la partida está abierto salvo con
`force: true`; `restore_backup` hace lo mismo, crea antes un backup de seguridad y cierra la partida
abierta. Los errores llegan como errores de herramienta MCP, en el idioma activo del servidor.

## Seguridad de tus partidas

- **Nada se escribe hasta que lo pides.** Las ediciones quedan en memoria hasta "Guardar partida".
- **Backup antes de cada escritura.** Guardar, restaurar e iniciar un intercambio crean antes una
  copia del estado en disco.
- **Protección frente a sobrescrituras.** Guardar se rechaza si el emulador de la partida (Azahar o melonDS) está abierto o si el archivo
  cambió en disco desde que se abrió. Se puede forzar de forma explícita.
- **Escritura atómica.** El archivo se escribe aparte y se sustituye al final.
- **Servidor solo local.** Escucha en `127.0.0.1` y rechaza peticiones de otros orígenes.

Los datos de la aplicación se guardan en:

| Sistema | Ruta |
| --- | --- |
| Windows | `%LOCALAPPDATA%\poke-manager` |
| macOS | `~/Library/Application Support/poke-manager` |
| Linux | `~/.local/share/poke-manager` |

## Limitaciones conocidas

- **Partidas sin guardar.** Si un juego aparece como "sin guardado válido", el archivo existe pero el
  juego todavía no ha guardado en él. Guarda dentro del juego y vuelve a abrir.
- **Hacks de ROM.** El chequeo de legalidad es el de PKHeX para el juego original, así que puede
  marcar como no legal un encuentro o movimiento que el hack sí permite.
- **Datos de movimientos y habilidades.** Cada movimiento muestra nombre, tipo, PP, categoría
  (Físico, Especial o Estado), potencia y precisión (en el editor, en las listas de aprendibles, en el
  selector y en el ranking de Combate). En el editor, los cuatro movimientos y las listas de
  aprendibles se dibujan con la misma ficha de movimiento (`MoveCard`), y los selectores de movimientos
  (`MoveSelector`) usan una ficha por opción, con el nombre completo en la primera línea; los
  recordables usan la ficha compacta (nombre y tipo). Potencia y precisión salen de una tabla embebida
  (`moves.csv`, datos de PokeAPI): los movimientos de estado no tienen potencia y los que nunca
  fallan no tienen precisión; ambos casos se ven «—». Los de potencia variable (como Patada Baja o
  Retroceso) muestran su potencia nominal. Las descripciones de movimientos, objetos y habilidades no
  están en PKHeX.Core: salen de otra tabla embebida (`descriptions.tsv`, textos del juego en español e
  inglés de PokeAPI, CC0, generada con `tools/generate_descriptions.py`) y se muestran como tooltip del
  nombre y del enlace de Dittobase. Si un texto no existe en el idioma activo se usa el del otro idioma
  y, si no existe en ninguno, no hay tooltip en el nombre.
- **Sprites.** Se descargan la primera vez desde Pokémon Showdown y PokeAPI y quedan en caché local.
  Sin conexión se muestra un marcador con el nombre.
- **macOS y Linux.** El código compila para ambas plataformas, pero el lanzamiento de Azahar solo se
  ha probado en Windows.
- **Alcance.** Los regalos misteriosos, los eventos y los editores específicos de cada juego no están
  incluidos todavía. El Pokédex solo consulta: no marca especies como vistas o capturadas.

## Arquitectura

```
poke-manager/
├── src/
│   ├── PokeManager.Core/      Librería: emuladores (Azahar, melonDS), PKHeX, backups e intercambios
│   ├── PokeManager.Server/    API HTTP (ASP.NET Core), servidor MCP y caché de sprites
│   └── PokeManager.Cli/       Ejecutable `poke-manager`
├── web/                       Interfaz (React, Vite, TypeScript)
└── tests/
    └── PokeManager.Tests/     Tests de Core y de la API (xUnit)
```

El ejecutable aloja la API y sirve la interfaz ya compilada desde `wwwroot`. La interfaz solo habla
con la API, de modo que toda la lógica de las partidas vive en `PokeManager.Core`.

## Desarrollo

```bash
dotnet test                                                      # Tests de Core y de la API
(cd web && bun test)                                             # Tests de la interfaz
dotnet run --project src/PokeManager.Cli -- serve --dev          # API + interfaz con recarga en caliente
```

`serve --dev` arranca la API (puerto 5177, o el de `--port`) y el servidor de Vite
(`bun run dev` en `web`, puerto 5174 fijo), muestra la salida de ambos en la misma consola y abre
el navegador en <http://localhost:5174> (salvo con `--no-browser`). Vite reenvía `/api` a la API de
la misma sesión. No hace falta compilar la interfaz (`bun run build`) ni se modifica `web/dist`.
Ctrl+C detiene la API y Vite; si Vite termina, la API también. Requiere [bun](https://bun.sh), haber
ejecutado `bun install` en `web` y lanzarlo desde el repositorio, no desde un ejecutable publicado.

Si prefieres dos terminales, el modo manual sigue funcionando:

```bash
dotnet run --project src/PokeManager.Cli -- serve --no-browser   # API en el puerto 5177
cd web && bun run dev                                            # Interfaz con recarga en caliente
```

Los tests generan sus propias partidas y directorios de Azahar y melonDS temporales; nunca tocan una
instalación real.

## Licencia

Poke Manager se distribuye bajo la [GNU General Public License v3.0](LICENSE), la misma licencia de
PKHeX.Core, de la que depende.

## Créditos y aviso legal

- [PKHeX](https://github.com/kwsch/PKHeX), de Kaphotics y colaboradores, aporta toda la lectura y
  escritura de partidas.
- [Azahar](https://azahar-emu.org) y [melonDS](https://melonds.kuribo64.net) son los emuladores a los
  que da soporte esta herramienta.
- Los sprites proceden de [Pokémon Showdown](https://pokemonshowdown.com) y de
  [PokeAPI](https://github.com/PokeAPI/sprites).
- Los enlaces de ayuda apuntan a [Dittobase](https://www.dittobase.com).

Este proyecto no está afiliado a Nintendo, Game Freak, The Pokémon Company ni a ninguno de los
proyectos anteriores. Pokémon es una marca registrada de sus respectivos propietarios. Úsalo solo
con copias de juegos y partidas que te pertenezcan.
