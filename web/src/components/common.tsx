import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { itemSprite, pokemonSprite } from "../api";
import { useI18n, useT } from "../I18nProvider";
import { noticeText, type Notice } from "../message";
import { filterOptions, matchesTypes } from "../search";
import type { NamedOption } from "../types";
import { useSpriteStyle } from "../spriteStyle";
import { TypeFilter } from "./TypeFilter";
import { Icon } from "./Icon";

/**
 * Image that falls back to a labelled placeholder, so nothing is ever shown as an empty hole. With `fallback`, an
 * image that fails to load is first replaced by that one (with its own class), and only then by the placeholder.
 */
export function Sprite({ src, label, size = 64, className = "", fallback }: {
  src: string | null;
  label: string;
  size?: number;
  className?: string;
  fallback?: { src: string; className?: string };
}) {
  const [stage, setStage] = useState<"main" | "fallback" | "failed">("main");
  useEffect(() => setStage("main"), [src, fallback?.src]);

  const current = stage === "main" ? src : stage === "fallback" ? fallback?.src ?? null : null;
  if (!current) {
    return (
      <span className={`sprite sprite-missing ${className}`} style={{ width: size, height: size }} title={label}>
        {label.slice(0, 3) || "?"}
      </span>
    );
  }
  return (
    <img
      className={`sprite ${stage === "fallback" ? fallback?.className ?? className : className}`}
      src={current}
      alt={label}
      title={label}
      width={size}
      height={size}
      loading="lazy"
      draggable={false}
      onError={() => setStage((now) => (now === "main" && fallback ? "fallback" : "failed"))}
    />
  );
}

/**
 * A Pokémon in the style chosen in Settings (HD render or pixel sprite). `hd` overrides the chosen style (true forces
 * the HD render, false the pixel sprite). The HD render falls back to the pixel sprite if it cannot be loaded.
 */
export function PokemonSprite({ spriteKey, label, size, hd }: { spriteKey: string; label: string; size?: number; hd?: boolean }) {
  const style = useSpriteStyle();
  if (spriteKey === "unknown") return <Sprite src={null} label={label} size={size} className="pixel" />;
  return hd ?? style === "hd"
    ? <Sprite src={pokemonSprite(spriteKey, { hd: true })} label={label} size={size} className="hd" fallback={{ src: pokemonSprite(spriteKey), className: "pixel" }} />
    : <Sprite src={pokemonSprite(spriteKey)} label={label} size={size} className="pixel" />;
}

export const ItemSprite = ({ spriteKey, label, size = 28 }: { spriteKey: string | null; label: string; size?: number }) => (
  <Sprite src={!spriteKey || spriteKey === "unknown" ? null : itemSprite(spriteKey)} label={label} size={size} className="pixel" />
);

/** The tooltip of a name: its description, or nothing at all when there is none (never an empty title). */
export const descriptionTitle = (description: string | null | undefined): string | undefined => description || undefined;

/** The tooltip of a Dittobase link: the description followed by the link text, or just the link text when there is no description. */
export const linkTitle = (description: string | null | undefined, text: string): string => (description ? `${description}\n${text}` : text);

/** Link to the matching Dittobase page; opens in a new tab. Its tooltip starts with the description when there is one. */
export function HelpLink({ url, label, title, description }: { url: string | null | undefined; label?: string; title?: string; description?: string | null }) {
  const t = useT();
  if (!url) return null;
  return (
    <a
      className="help-link"
      href={url}
      target="_blank"
      rel="noreferrer"
      title={linkTitle(description, title ?? t("common.dittobase"))}
      onClick={(event) => event.stopPropagation()}
    >
      {label ?? t("common.help")}
      <Icon name="external" size={12} />
    </a>
  );
}

export interface PickerOption {
  id: number;
  name: string;
  /** Small text on the right, e.g. a Pokédex number or a move's type. */
  detail?: string;
  icon?: ReactNode;
  helpUrl?: string | null;
  /** Ids of the Pokémon types of this choice; used by the picker's type filter. */
  types?: number[];
  /** Game text shown as the tooltip of the name and at the start of the help link's tooltip. */
  description?: string | null;
}

const MAX_RESULTS = 80;

/**
 * Searchable drop-down showing an icon and name for every choice, with a help link per row.
 * `renderOption` and `renderValue` replace how a row and the chosen value are drawn (the help link, search and keys stay the same);
 * `className` is added to the root so a specialised picker can restyle it.
 * With `typeFilter` (the types that can be chosen) the popover also offers a type filter and only lists options that have one of them.
 */
export function Picker({ options, value, onChange, placeholder, disabled, ariaLabel, className, renderOption, renderValue, typeFilter }: {
  options: PickerOption[];
  value: number | null;
  onChange: (id: number) => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  renderOption?: (option: PickerOption, selected: boolean) => ReactNode;
  renderValue?: (option: PickerOption) => ReactNode;
  typeFilter?: NamedOption[];
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [selectedTypes, setSelectedTypes] = useState<number[]>([]);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const current = useMemo(() => options.find((o) => o.id === value) ?? null, [options, value]);

  const matches = useMemo(
    () => filterOptions(typeFilter ? options.filter((o) => matchesTypes(o.types?.map((id) => ({ id })), selectedTypes)) : options, query, MAX_RESULTS),
    [options, query, typeFilter, selectedTypes],
  );

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => setActive(0), [query, open, selectedTypes]);

  const choose = (option: PickerOption) => {
    onChange(option.id);
    setOpen(false);
    setQuery("");
  };

  /**
   * Keys of the whole popover, so they work from the search box and from the type filter alike: Escape closes it
   * (focus back on the button), the arrows move through the list and Enter chooses from the search box. The type
   * selector keeps its own arrows and Enter, and the filter's buttons keep Enter (they remove a chip / clear); an
   * arrow pressed on one of them moves the highlight and hands the focus back to the search box, so Enter then chooses.
   */
  const onPopoverKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (event.key === "Escape") { setOpen(false); toggle.current?.focus(); return; }
    if (target.tagName === "SELECT") return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive((a) => event.key === "ArrowDown" ? Math.min(a + 1, matches.length - 1) : Math.max(a - 1, 0));
      if (target.tagName !== "INPUT") input.current?.focus();
    } else if (event.key === "Enter" && target.tagName === "INPUT" && matches[active]) { event.preventDefault(); choose(matches[active]); }
  };

  return (
    <div className={className ? `picker ${className}` : "picker"} ref={root}>
      <button
        ref={toggle}
        type="button"
        className="picker-button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {current ? (
          renderValue ? renderValue(current) : (
            <>
              {current.icon}
              <span className="picker-name" title={current.description || current.name}>{current.name}</span>
            </>
          )
        ) : (
          <span className="picker-placeholder">{placeholder ?? t("common.choose")}</span>
        )}
        <span className="picker-caret"><Icon name="chevronDown" /></span>
      </button>
      {open && (
        <div className="picker-popover" onKeyDown={onPopoverKeyDown}>
          <input
            ref={input}
            className="picker-search"
            placeholder={t("picker.search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {typeFilter && <TypeFilter className="picker-type-filter" types={typeFilter} selected={selectedTypes} onChange={setSelectedTypes} />}
          <ul className="picker-list" role="listbox">
            {matches.length === 0 && <li className="picker-empty">{t("common.noResults")}</li>}
            {matches.map((option, index) => (
              <li
                key={option.id}
                role="option"
                aria-selected={option.id === value}
                className={`picker-option${index === active ? " active" : ""}${option.id === value ? " selected" : ""}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(option)}
              >
                {renderOption ? renderOption(option, option.id === value) : (
                  <>
                    {option.icon}
                    <span className="picker-name" title={option.description || option.name}>{option.name}</span>
                    {option.detail && <span className="picker-detail">{option.detail}</span>}
                  </>
                )}
                <HelpLink url={option.helpUrl} label="?" title={t("common.dittobaseItem", { name: option.name })} description={option.description} />
              </li>
            ))}
          </ul>
          {matches.length === MAX_RESULTS && <div className="picker-more">{t("picker.more")}</div>}
        </div>
      )}
    </div>
  );
}

/** The class that gives the halo behind a hero sprite the colour of the Pokémon's first type (empty without types). */
export const haloClass = (types: { id: number }[]): string => (types[0] ? `halo-${types[0].id}` : "");

export function TypeBadge({ type, name }: { type: number; name: string }) {
  if (!name) return null;
  return <span className={`type-badge type-${type}`}>{name}</span>;
}

export function GenderIcon({ gender }: { gender: number }) {
  const t = useT();
  if (gender === 0) return <span className="gender male" title={t("gender.male")}>♂</span>;
  if (gender === 1) return <span className="gender female" title={t("gender.female")}>♀</span>;
  return null;
}

/** A banner for a message (error or notice); the text is translated when drawn, so it follows the active language. */
export function NoticeBanner({ kind, message, onDismiss, children }: {
  kind: "error" | "ok";
  message: Notice | null;
  onDismiss?: () => void;
  children?: ReactNode;
}) {
  const { t, language } = useI18n();
  const text = noticeText(message, language);
  if (!text) return null;
  return (
    <div className={kind === "error" ? "banner banner-error" : "banner banner-ok"} role={kind === "error" ? "alert" : undefined}>
      <Icon name={kind === "error" ? "alertCircle" : "checkCircle"} size={18} />
      <span>{text}</span>
      {children}
      {onDismiss && <button type="button" className="link-button" onClick={onDismiss}><Icon name="x" size={14} />{t("common.close")}</button>}
    </div>
  );
}

export function ErrorBanner({ message, onDismiss }: { message: string | Notice | null; onDismiss?: () => void }) {
  return <NoticeBanner kind="error" message={typeof message === "string" ? { text: message } : message} onDismiss={onDismiss} />;
}
