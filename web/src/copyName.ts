/** The text a copy-name button puts on the clipboard: the species name plus ` · form` when the form has a name. Never the nickname. */
export const copyName = (speciesName: string, formName?: string | null): string =>
  formName?.trim() ? `${speciesName} · ${formName}` : speciesName;

/** Writes text to the system clipboard; false when the clipboard is unavailable or rejects (it never throws). */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
    if (!clipboard?.writeText) return false;
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
