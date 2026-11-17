import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { ErrorBanner, NoticeBanner } from "./components/common";
import { I18nContext, makeI18n } from "./I18nProvider";
import type { Language } from "./i18n";
import { errorNotice, keyNotice, noticeText } from "./message";

const draw = (language: Language, node: ReactNode) =>
  renderToStaticMarkup(<I18nContext.Provider value={makeI18n(language, async () => {})}>{node}</I18nContext.Provider>);

describe("banner messages", () => {
  test("a notice stored as a key is drawn in whichever language is active", () => {
    const saved = keyNotice("app.savedBackup", { id: "b1" });
    const es = draw("es", <NoticeBanner kind="ok" message={saved} />);
    const en = draw("en", <NoticeBanner kind="ok" message={saved} />);
    expect(es).toContain(noticeText(saved, "es")!);
    expect(en).toContain(noticeText(saved, "en")!);
    expect(es).not.toBe(en);
    expect(en).toContain("b1");
  });

  test("an application error stored as a key is drawn in the active language", () => {
    const failed = keyNotice("app.saved");
    expect(draw("en", <ErrorBanner message={failed} />)).toContain(noticeText(failed, "en")!);
    expect(draw("es", <ErrorBanner message={failed} />)).toContain(noticeText(failed, "es")!);
  });

  test("a server error stays on screen with its actions after the language changes", () => {
    const error = errorNotice(new Error("No se pudo guardar"));
    const action = <button type="button">Save anyway</button>;
    for (const language of ["es", "en"] as const) {
      const html = draw(language, <NoticeBanner kind="error" message={error} onDismiss={() => {}}>{action}</NoticeBanner>);
      expect(html).toContain("No se pudo guardar");
      expect(html).toContain("Save anyway");
      expect(html).toContain('role="alert"');
    }
  });

  test("a plain error text is drawn as it is", () => {
    expect(draw("en", <ErrorBanner message="boom" />)).toContain("boom");
  });

  test("nothing is drawn without a message", () => {
    expect(draw("en", <NoticeBanner kind="error" message={null} />)).toBe("");
    expect(draw("en", <ErrorBanner message={null} />)).toBe("");
    expect(noticeText(null, "en")).toBeNull();
  });

  test("the dismiss button is labelled in the active language", () => {
    const message = keyNotice("app.saved");
    const es = draw("es", <NoticeBanner kind="ok" message={message} onDismiss={() => {}} />);
    const en = draw("en", <NoticeBanner kind="ok" message={message} onDismiss={() => {}} />);
    expect(es).not.toBe(en);
  });
});
