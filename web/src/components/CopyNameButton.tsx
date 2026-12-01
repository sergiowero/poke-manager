import { useEffect, useRef, useState } from "react";
import type { MessageKey, Params } from "../i18n";
import { copyName, writeClipboard } from "../copyName";
import { Icon } from "./Icon";

/** How long the copied / failed state stays before the button goes back to its copy icon. */
export const COPY_FEEDBACK_MS = 1500;

type State = "idle" | "copied" | "failed";

interface Props {
  speciesName: string;
  /** Localized form name; empty (or missing) for the default form. */
  formName?: string | null;
  t: (key: MessageKey, params?: Params) => string;
  className?: string;
}

/**
 * Small icon button that copies a Pokémon's name (species plus form, never the nickname) to the clipboard and
 * shows a transient copied / failed state. It only reads the displayed data: it never touches the save.
 */
export function CopyNameButton({ speciesName, formName, t, className }: Props) {
  const [state, setState] = useState<State>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const name = copyName(speciesName, formName);
  const label = state === "copied" ? t("copy.copied") : state === "failed" ? t("copy.failed") : t("copy.label", { name });

  const onClick = async () => {
    const ok = await writeClipboard(name);
    setState(ok ? "copied" : "failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), COPY_FEEDBACK_MS);
  };

  return (
    <button
      type="button"
      className={className ? `copy-name ${className}` : "copy-name"}
      data-state={state}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon name={state === "copied" ? "check" : state === "failed" ? "alertCircle" : "copy"} size={14} />
    </button>
  );
}
