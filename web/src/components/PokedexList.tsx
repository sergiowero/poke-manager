import type { KeyboardEvent } from "react";
import { useT } from "../I18nProvider";
import type { MessageKey } from "../i18n";
import { entryNumber, formatNumber, summaryKinds, type DexMode } from "../pokedex";
import type { PokedexEntry } from "../types";
import { PokemonSprite, TypeBadge, haloClass } from "./common";

export type ViewMode = "cards" | "list";

/** What makes an element open an entry: a click or Enter (Space too), so cards and rows work from the keyboard. */
const opener = (onOpen: () => void) => ({
  role: "button" as const,
  tabIndex: 0,
  onClick: onOpen,
  onKeyDown: (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onOpen();
    }
  },
});

const Types = ({ entry }: { entry: PokedexEntry }) => (
  <span className="dex-types">{entry.types.map((type) => <TypeBadge key={type.id} type={type.id} name={type.name} />)}</span>
);

/** The caught mark: visible text with a check, so it does not rely on colour. Nothing is drawn for species not caught yet. */
const CaughtMark = ({ entry }: { entry: PokedexEntry }) => {
  const t = useT();
  return entry.caught ? <span className="dex-caught"><span aria-hidden="true">✓ </span>{t("pokedex.caught")}</span> : null;
};

/** The accessible name of an entry's card or row: it replaces the content, so it also says whether the species is caught. */
const labelOf = (t: ReturnType<typeof useT>, entry: PokedexEntry) =>
  t(entry.caught ? "pokedex.openCaught" : "pokedex.open", { name: entry.name });

const Obtain = ({ entry }: { entry: PokedexEntry }) => {
  const t = useT();
  return (
    <span className="dex-obtain">
      {summaryKinds(entry.obtain).map((kind) => (
        <span key={kind} className={`dex-obtain-chip dex-obtain-${kind}`}>{t(`pokedex.obtain.${kind}` as MessageKey)}</span>
      ))}
    </span>
  );
};

/** The entries as a grid of cards or as table rows; both show the number of the active mode, sprite, name and type badges. */
export function PokedexList({ entries, mode, view, onOpen }: {
  entries: PokedexEntry[];
  mode: DexMode;
  view: ViewMode;
  onOpen: (species: number) => void;
}) {
  const t = useT();
  if (view === "cards") {
    return (
      <ul className="dex-cards">
        {entries.map((entry) => (
          <li key={entry.species}>
            <div className={`dex-card${entry.caught ? " dex-caught-entry" : " dex-missing"} ${haloClass(entry.types)}`.trim()} aria-label={labelOf(t, entry)} {...opener(() => onOpen(entry.species))}>
              <span className="dex-number">{formatNumber(entryNumber(entry, mode))}</span>
              <PokemonSprite spriteKey={entry.spriteKey} label={entry.name} size={72} />
              <span className="dex-name">{entry.name}</span>
              <CaughtMark entry={entry} />
              <Types entry={entry} />
              <Obtain entry={entry} />
            </div>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="dex-table-scroll">
      <table className="dex-table">
        <thead>
          <tr>
            <th>{t("pokedex.colNumber")}</th><th />
            <th>{t("pokedex.colName")}</th><th>{t("pokedex.colCaught")}</th><th>{t("pokedex.colTypes")}</th>
            <th>{t("pokedex.colRegion")}</th><th>{t("pokedex.colObtain")}</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.species} className={`dex-row${entry.caught ? " dex-caught-entry" : " dex-missing"}`} aria-label={labelOf(t, entry)} {...opener(() => onOpen(entry.species))}>
              <td className="dex-number">{formatNumber(entryNumber(entry, mode))}</td>
              <td><PokemonSprite spriteKey={entry.spriteKey} label={entry.name} size={40} /></td>
              <td className="dex-name">{entry.name}</td>
              <td><CaughtMark entry={entry} /></td>
              <td><Types entry={entry} /></td>
              <td>{entry.regionName}</td>
              <td><Obtain entry={entry} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
