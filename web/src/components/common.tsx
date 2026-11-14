import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { itemSprite, pokemonSprite } from "../api";

/** Image that falls back to a labelled placeholder, so nothing is ever shown as an empty hole. */
export function Sprite({ src, label, size = 64, className = "" }: { src: string | null; label: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
    return (
      <span className={`sprite sprite-missing ${className}`} style={{ width: size, height: size }} title={label}>
        {label.slice(0, 3) || "?"}
      </span>
    );
  }
  return (
    <img
      className={`sprite ${className}`}
      src={src}
      alt={label}
      title={label}
      width={size}
      height={size}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}

export const PokemonSprite = ({ spriteKey, label, size }: { spriteKey: string; label: string; size?: number }) => (
  <Sprite src={spriteKey === "unknown" ? null : pokemonSprite(spriteKey)} label={label} size={size} className="pixel" />
);

export const ItemSprite = ({ spriteKey, label, size = 28 }: { spriteKey: string | null; label: string; size?: number }) => (
  <Sprite src={!spriteKey || spriteKey === "unknown" ? null : itemSprite(spriteKey)} label={label} size={size} className="pixel" />
);

/** Link to the matching Dittobase page; opens in a new tab. */
export function HelpLink({ url, label = "Ayuda", title }: { url: string | null | undefined; label?: string; title?: string }) {
  if (!url) return null;
  return (
    <a
      className="help-link"
      href={url}
      target="_blank"
      rel="noreferrer"
      title={title ?? "Ver en Dittobase"}
      onClick={(event) => event.stopPropagation()}
    >
      {label} ↗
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
}

const MAX_RESULTS = 80;

const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Searchable drop-down showing an icon and name for every choice, with a help link per row. */
export function Picker({ options, value, onChange, placeholder = "Elegir…", disabled, ariaLabel }: {
  options: PickerOption[];
  value: number | null;
  onChange: (id: number) => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const current = useMemo(() => options.find((o) => o.id === value) ?? null, [options, value]);

  const matches = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return options.slice(0, MAX_RESULTS);
    const starts: PickerOption[] = [];
    const contains: PickerOption[] = [];
    for (const option of options) {
      const name = normalize(option.name);
      if (name.startsWith(q) || String(option.id) === q) starts.push(option);
      else if (name.includes(q)) contains.push(option);
    }
    return [...starts, ...contains].slice(0, MAX_RESULTS);
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => setActive(0), [query, open]);

  const choose = (option: PickerOption) => {
    onChange(option.id);
    setOpen(false);
    setQuery("");
  };

  return (
    <div className="picker" ref={root}>
      <button
        type="button"
        className="picker-button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {current ? (
          <>
            {current.icon}
            <span className="picker-name">{current.name}</span>
          </>
        ) : (
          <span className="picker-placeholder">{placeholder}</span>
        )}
        <span className="picker-caret">▾</span>
      </button>
      {open && (
        <div className="picker-popover">
          <input
            ref={input}
            className="picker-search"
            placeholder="Buscar por nombre o número…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") { event.preventDefault(); setActive((a) => Math.min(a + 1, matches.length - 1)); }
              else if (event.key === "ArrowUp") { event.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              else if (event.key === "Enter" && matches[active]) { event.preventDefault(); choose(matches[active]); }
              else if (event.key === "Escape") setOpen(false);
            }}
          />
          <ul className="picker-list" role="listbox">
            {matches.length === 0 && <li className="picker-empty">Sin resultados</li>}
            {matches.map((option, index) => (
              <li
                key={option.id}
                role="option"
                aria-selected={option.id === value}
                className={`picker-option${index === active ? " active" : ""}${option.id === value ? " selected" : ""}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(option)}
              >
                {option.icon}
                <span className="picker-name">{option.name}</span>
                {option.detail && <span className="picker-detail">{option.detail}</span>}
                <HelpLink url={option.helpUrl} label="?" title={`Ver ${option.name} en Dittobase`} />
              </li>
            ))}
          </ul>
          {matches.length === MAX_RESULTS && <div className="picker-more">Escribe para ver más resultados</div>}
        </div>
      )}
    </div>
  );
}

export function TypeBadge({ type, name }: { type: number; name: string }) {
  if (!name) return null;
  return <span className={`type-badge type-${type}`}>{name}</span>;
}

export function GenderIcon({ gender }: { gender: number }) {
  if (gender === 0) return <span className="gender male" title="Macho">♂</span>;
  if (gender === 1) return <span className="gender female" title="Hembra">♀</span>;
  return null;
}

export function ErrorBanner({ message, onDismiss }: { message: string | null; onDismiss?: () => void }) {
  if (!message) return null;
  return (
    <div className="banner banner-error" role="alert">
      <span>{message}</span>
      {onDismiss && <button type="button" className="link-button" onClick={onDismiss}>Cerrar</button>}
    </div>
  );
}
