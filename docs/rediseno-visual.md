# Rediseño visual de Poke Manager — propuesta

Estado: **implementado** F0–F7 (rama `claude/pok-manager-design-overhaul-0e7312`, commits locales, sin PR).
Referencia analizada: ficha de Aegislash X/Y en RankedBoost (`rankedboost.com/pokemon/aegislash/x-y/`), revisada el 2026-12-06.

## Objetivo y reglas

Cambiar **solo el diseño y la visualización**. Poke Manager debe seguir funcionando exactamente igual:

- **No cambia**: endpoints de `Api.cs`, DTOs de `Saves/Dtos.cs`, rutas (`routes.ts`), flujos (`flows.ts`, `editorKey.ts`),
  cálculos (`damage.ts`, `matchup.ts`, `StatCalculator`, `MatchupCalculator`), claves i18n existentes (solo se añaden),
  nombres accesibles (`aria-label`, textos de botones) y el comportamiento de guardar/backup.
- **Se conservan** las clases CSS que consultan los tests (`dex-detail`, `dex-card`, `dex-back`, `dex-row`, `dex-family`,
  `dex-description`, `dex-view-list`, `dex-mode`, `dex-stat-fill`, `type-badge`, `type-chip`, `type-filter-add`,
  `battle-detail`, `battle-box`, `battle-row`, `battle-row-move`, `battle-ranking`, `battle-family`, `battle-target`,
  `battle-target-link`, `battle-stats`, `battle-stats-scroll`, `move-card-name`, `move-card-compact`, `move-stats`,
  `move-damage`, `move-power`, `move-accuracy`, `move-row`, `advantage-pill`, `danger-pill`, `help-link`,
  `stats-sum-row`, `learn-category-chip`, `evolution-condition`, `picker-name`, `views`). Se puede **añadir** markup y
  clases, no quitar ni renombrar estas.
- Cada fase es un PR independiente que deja `bun test`, `bun run build` y `dotnet test` en verde.

## Lo que aporta la referencia

| Patrón de RankedBoost | Dónde encaja en Poke Manager | Datos que ya tenemos |
| --- | --- | --- |
| Tarjeta "hero" oscura: nombre grande, juego, chips de tipo, descripción, sprite HD centrado con halo | Ficha del Pokédex, objetivo de Combate, cabecera del editor | nombre, forma, tipos, descripción, región, nº nacional/regional |
| Radar hexagonal de stats con el total (BST) en el centro | Ficha del Pokédex y Combate | `baseStats` |
| Filas de stat: valor base en pastilla de color por nivel, barra, rango mín–máx | Ficha, Combate, pestaña Stats del editor | `baseStats`, rangos por nivel, IV/EV |
| Chips "Débil a / Inmune a" con multiplicador `×2`, `×0` y matriz ×4/×2/×½/×¼/×0 | Debilidades y fortalezas | `DefenseProfile` |
| Cadena evolutiva en círculos con el método en una cápsula (Nivel 35, Piedra Noche) | `EvolutionFamily` | miembros, `EvolutionLevel`, condiciones |
| "Cómo conseguirlo" en tarjetas por paso (ruta, nivel, método) | Cómo conseguirla | `ObtainMethod`, ubicaciones, niveles |
| Tabla de movimientos: icono de categoría, potencia, precisión, PP, columnas en mono | Pestaña Movimientos, Learnset, recomendación | categoría, potencia, precisión, PP, daño |
| "Mejor build": naturaleza en chip, EVs en barras, 4 movimientos | Recomendación | rol, naturaleza, EVs, movimientos |
| Barra de secciones con indicador dorado | Pestañas del editor y navegación principal | — |

Lo que **no** se copia: logotipo, marca, fuentes propietarias ("RB Amp"), textos, imágenes de su CDN, anuncios, ni
funciones que necesitan datos que no tenemos (gimnasios, tier list, eventos).

## Sprites

**Se pueden obtener**, pero no recomiendo depender de ellos. Patrones (todos en `img.rankedboost.com/wp-content/plugins/k-Pokemon/assets/`, responden 200 sin comprobar el `Referer`):

| Uso en su página | Ruta |
| --- | --- |
| Sprite grande del hero (render de Pokémon HOME) | `sprites/{especie}/gen8/normal/home-{especie}[-{forma}].png` |
| Arte oficial | `optimized/pokemon-images/sprites-official/{especie}.webp` |
| Modelo 3D de X/Y | `optimized/pokemon-images/sprites/{especie}/gen6/normal/x-y-{especie}[-{forma}].webp` |
| Shiny | `sprites/{especie}/shiny/x-y-{especie}.png` |
| Icono pequeño (menús) | `optimized/pokemon-images/sprites-front/{especie}.webp` |
| Iconos de tipo / objetos / líderes | `images/types-lg/{Tipo}.png`, `images/items/{objeto}.png`, `trainers/gen6/{nombre}.webp` |

Por qué no usarlos: son recursos de Nintendo/Game Freak alojados por un tercero sin licencia para reutilizarlos, su
CDN puede bloquear o renombrar en cualquier momento y sus nombres de forma no coinciden con nuestras claves.

**Alternativa elegida**: el sprite grande de RankedBoost es el render de Pokémon HOME, y Showdown sirve **el mismo
render con exactamente las claves que ya genera `SpriteSources.PokemonKey`** (`aegislash`, `aegislash-blade`,
`vulpix-alola`, `charizard-megay`…), 192×192 PNG:

- `https://play.pokemonshowdown.com/sprites/home/{clave}.png`
- `https://play.pokemonshowdown.com/sprites/home-shiny/{clave}.png`

El cambio cabe en `SpriteSources` + `SpriteCache`, sin tocar DTOs.

## Sistema de diseño

Tema nuevo **"Vitrina"** (oscuro primero, con variante clara), añadido a `THEMES`; los seis temas actuales siguen
funcionando porque solo redefinen tokens.

- Superficies: `--void-0 #060810` (página), `--void-1 #0A0D18` (hero), `--void-2 #0F1322` (panel), `--void-3 #151A2E`
  (elevado/inputs), `--void-4 #1C2340` (hover), `--void-5 #273052` (activo).
- Texto: `--ink-1 #EEF1FF` títulos, `--ink-2 #AEB6D6` cuerpo, `--ink-3 #8A92B4` secundario.
- Líneas: `rgba(174,182,214,.08 / .16 / .28)`; destacada `rgba(232,194,104,.38)`.
- Acento dorado: `#E8C268` (hover `#F0D28A`, texto sobre oro `#171106`); secundario turquesa `#59E3CB`; enlaces `#58A6FF`.
- Niveles de stat (sustituyen rojo/ámbar/verde/cian actuales): `<60 #FF5C69`, `60–89 #8E97B8`, `90–119 #5A9EFF`,
  `120–149 #43D9A3`, `≥150 #F0C05F`.
- Tipos: paleta estándar (`fire #EE8130`, `water #6390F0`, `grass #7AC74C`, `ghost #735797`, `steel #B7B7CE`…) como
  `--type-N` (N = id de tipo de PKHeX), usada por `.type-badge.type-N`, chips y halos.
- Tipografía (OFL, autoalojada con `@fontsource` para que funcione sin conexión): **Archivo** 700–800 títulos,
  **Instrument Sans** texto, **Spline Sans Mono** cifras y etiquetas de datos.
- Radios 8/12/14 px; sombra `0 8px 24px -8px rgba(2,4,10,.65)`; foco con anillo dorado.

## Fases

Tamaño relativo: S (≤1 día), M (2–3 días), L (≥4 días).

### F0 · Fundaciones (S)
- [x] `bun add @fontsource-variable/archivo @fontsource-variable/instrument-sans @fontsource/spline-sans-mono`, importarlas en `main.tsx`.
- [x] Tokens nuevos en `styles.css` (`--void-*`, `--ink-*`, `--line-*`, `--gold-*`, `--tier-*`, `--type-*`) y tema `vitrina` en `theme.ts`/`styles.css` (claro y oscuro); muestra en `SettingsMenu`.
- [x] `vitrina` es el `DEFAULT_THEME`; los usuarios con tema guardado conservan el suyo.
- [x] `statTier` gana un quinto nivel (`dex-stat-elite`, ≥150) sin quitar los cuatro existentes.

### F1 · Sprites HD (M)
- [x] `SpriteSources.PokemonUrl(key, hd)`: `home/` y `home-shiny/` de Showdown; reutiliza el mismo fallback a la especie base ante 404.
- [x] `SpriteCache`: nuevo `kind` `pokemon-hd` (carpeta propia en `AppPaths.SpritesDir`); si HOME no tiene el sprite (huevo, formas raras), cae al gen5.
- [x] `api.ts`: `pokemonSprite(key, { hd })`; `PokemonSprite` acepta `hd` y quita `pixel` cuando es HD.
- [x] Preferencia por navegador "Sprites: Pixel (Gen 5) / HD (HOME)" en `SettingsMenu` (localStorage, como el tema). Heroes (ficha del Pokédex, cabecera del editor, rival de combate) y cuadrícula de cajas según la preferencia.
- [x] Tests: `SpriteCache` con `SpriteHttpHandler` falso (HD ok, HD 404 → gen5), y del selector.

### F2 · Marco de la app (S)
- [x] Topbar cristal oscuro, `game-chip` con el color de la versión, `.views` como pestañas subrayadas con indicador dorado.
- [x] Botón "Guardar partida" dorado (`button.primary`), banners con superficie `void-3` y borde de color.
- [x] Lista de partidas: tarjeta por juego con banda del color de la versión (X azul, Y rojo, ROZA…).

### F3 · Ficha del Pokédex y objetivo de Combate (L)
- [x] Hero: sprite HD con halo del color del primer tipo, nombre en Archivo 30px, número, chips de tipo, controles de nivel y forma en el borde derecho.
- [x] Componente nuevo `StatRadar` (SVG puro, sin librerías) con el total en el centro, junto al hero.
- [x] Filas de stat: pastilla con el valor base coloreada por nivel, barra y rango mín–máx en mono (mismo `dex-stat-fill`).
- [x] Debilidades: fila de chips "Débil a ×2 / Inmune ×0" en el hero + matriz completa en su sección.
- [x] `EvolutionFamily`: horizontal con círculos, método en cápsula entre miembros, actual con aro dorado (vertical en móvil).
- [x] Cómo conseguirla: tarjetas por método con lugar, niveles y chip del método.
- [x] Recomendación: tarjeta "build" (rol, naturaleza en chip, EVs como barras, movimientos en tabla).

### F4 · Cajas y editor (M)
- [x] Huecos oscuros con halo sutil del tipo al pasar el ratón, seleccionado con aro dorado, objeto equipado en esquina.
- [x] Cabecera del editor como mini-hero (sprite HD, chips, legalidad).
- [x] Pestaña Stats: IV/EV como barras por nivel, total en mono; Movimientos y Learnset con la tabla de la referencia.

### F5 · Ranking de Combate (M)
- [x] Filas tipo tabla: sprite, nombre, veredicto (▲►▼ en pastilla), mejor movimiento con categoría, daño como barra mín–máx.
- [x] Corregir el fallo actual: con ~800 px de ancho la columna del nombre se comprime a una letra y el texto sale en vertical (`.battle-row-main` sin ancho mínimo).

### F6 · Resto de vistas (S)
- [x] Lista/tarjetas del Pokédex, Entrenador, Mochila y Backups con los mismos tokens y tablas.

### F7 · Verificación (S)
- [x] `bun test`, `bun run build`, `dotnet test` (496 tests .NET en verde; en web, 0 fallos estables en 3 ejecuciones).
- [x] Revisión visual en claro/oscuro a 400, 800 y 1280 px de las vistas de cada fase. Corregido de paso: la tabla de
  la Mochila desbordaba la página a 400 px (ahora hace scroll propio) y la celda del objeto no alineaba el borde de la fila.

## Riesgos

- **Tests acoplados al markup**: se mitiga con la lista de clases conservadas; el markup nuevo se añade alrededor.
- **Contraste del tema claro**: el oro sobre blanco no llega a 4.5:1; en claro el acento de texto pasa a `#8A6418`.
- **Peso de los HD** (~20 KB cada uno frente a ~1 KB del gen5): se cachean en disco igual que hoy; la preferencia Pixel/HD cubre equipos lentos.
- **HOME sin algunas formas** (huevos, totems): fallback a gen5 en el servidor.
