import { useEffect, useRef, useState } from "react";
import { LanguageSelect, useT } from "../I18nProvider";
import type { MessageKey } from "../i18n";
import { DEFAULT_SPRITE_STYLE, SPRITE_STYLES, setSpriteStyle, useSpriteStyle, type SpriteStyle } from "../spriteStyle";
import { DEFAULT_THEME, THEMES, applyTheme, loadTheme, saveTheme, type ThemeId } from "../theme";
import { Icon } from "./Icon";

/** The colour theme list: one radio per theme, with its swatch; choosing one applies and remembers it at once. */
export function ThemePicker({ theme, onChange }: { theme: ThemeId; onChange: (theme: ThemeId) => void }) {
  const t = useT();
  return (
    <div className="theme-list" role="radiogroup" aria-label={t("settings.theme")}>
      {THEMES.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={theme === option.id}
          aria-label={t(`theme.${option.id}` as MessageKey)}
          className={`theme-option theme-${option.id}${theme === option.id ? " active" : ""}`}
          onClick={() => onChange(option.id)}
        >
          <span className="theme-swatch" aria-hidden="true">
            {option.swatch.map((color) => <span key={color} style={{ background: color }} />)}
          </span>
          <span className="theme-name">{t(`theme.${option.id}` as MessageKey)}</span>
          {option.id === DEFAULT_THEME && <span className="theme-default">{t("settings.default")}</span>}
          {theme === option.id && <Icon name="check" size={15} className="theme-check" />}
        </button>
      ))}
    </div>
  );
}

/** How Pokémon are drawn in lists and boxes: one radio per style; choosing one applies to the whole page and is remembered. */
export function SpriteStylePicker({ style, onChange }: { style: SpriteStyle; onChange: (style: SpriteStyle) => void }) {
  const t = useT();
  return (
    <div className="segmented sprite-style-list" role="radiogroup" aria-label={t("settings.sprites")}>
      {SPRITE_STYLES.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={style === option}
          title={option === DEFAULT_SPRITE_STYLE ? t("settings.default") : undefined}
          className={`sprite-style-option${style === option ? " active" : ""}`}
          onClick={() => onChange(option)}
        >
          {t(`sprites.${option}` as MessageKey)}
        </button>
      ))}
    </div>
  );
}

/** Gear button in the top bar with the page's preferences: language, colour theme and sprite style. */
export function SettingsMenu() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeId>(loadTheme);
  const spriteStyle = useSpriteStyle();
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const choose = (next: ThemeId) => {
    setTheme(next);
    applyTheme(next);
    saveTheme(next);
  };

  return (
    <div className="settings" ref={root}>
      <button
        ref={toggle}
        type="button"
        className="icon-button settings-toggle"
        aria-label={t("settings.title")}
        title={t("settings.title")}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="settings" size={18} />
      </button>
      {open && (
        <div
          className="settings-popover"
          role="dialog"
          aria-label={t("settings.title")}
          onKeyDown={(event) => {
            if (event.key === "Escape") { setOpen(false); toggle.current?.focus(); }
          }}
        >
          <h3><Icon name="globe" size={14} />{t("settings.language")}</h3>
          <LanguageSelect />
          <h3><Icon name="palette" size={14} />{t("settings.theme")}</h3>
          <ThemePicker theme={theme} onChange={choose} />
          <h3><Icon name="sparkles" size={14} />{t("settings.sprites")}</h3>
          <SpriteStylePicker style={spriteStyle} onChange={(next) => setSpriteStyle(next)} />
        </div>
      )}
    </div>
  );
}
