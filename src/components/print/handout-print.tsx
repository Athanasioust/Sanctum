"use client";

import { useEffect, useRef, useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/i18n/i18n-provider";

type PrintableHandout = { title: string; imageUrl: string | null; html: string };

/** Resolves once an image has loaded or failed; either way it's settled. */
function settled(img: HTMLImageElement): Promise<void> {
  if (img.complete) return Promise.resolve();
  return new Promise((resolve) => {
    img.addEventListener("load", () => resolve(), { once: true });
    img.addEventListener("error", () => resolve(), { once: true });
  });
}

/**
 * The handout document. Once its fonts and images have settled it sets
 * `data-print-ready` on <html>, which the desktop export waits for before it
 * takes the PDF or the picture.
 */
export function HandoutPrint({
  handout,
  capture,
  dmCopy = false,
}: {
  handout: PrintableHandout | null;
  /** Rendered for the desktop export: no on-screen toolbar. */
  capture: boolean;
  /** The DM's own copy, secrets included: marked so it isn't handed out by mistake. */
  dmCopy?: boolean;
}) {
  const t = useT();
  const rootRef = useRef<HTMLDivElement>(null);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    const html = document.documentElement;
    if (!handout) {
      html.dataset.printReady = "missing";
      return;
    }
    let cancelled = false;
    const images = Array.from(rootRef.current?.querySelectorAll("img") ?? []);
    void Promise.all([document.fonts.ready, ...images.map(settled)]).then(() => {
      if (!cancelled) html.dataset.printReady = "1";
    });
    return () => {
      cancelled = true;
      delete html.dataset.printReady;
    };
  }, [handout]);

  if (!handout) {
    return (
      <main className="handout-print-page">
        <p className="handout-print-missing">{t("handout.export.missing")}</p>
      </main>
    );
  }

  return (
    <main className="handout-print-page">
      {capture ? null : (
        <div className="handout-print-toolbar">
          <span>{t("handout.export.browserHint")}</span>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-4" /> {t("handout.export.print")}
          </Button>
        </div>
      )}
      <article ref={rootRef} className="handout-doc">
        {dmCopy ? <p className="handout-doc-dm-copy">{t("handout.export.dmCopyBanner")}</p> : null}
        <h1 className="handout-doc-title">{handout.title}</h1>
        <div className="handout-doc-rule" aria-hidden />
        {handout.imageUrl && !imageFailed ? (
          // eslint-disable-next-line @next/next/no-img-element -- any URL the DM pasted, local or not
          <img
            src={handout.imageUrl}
            alt=""
            className="handout-doc-image"
            onError={() => setImageFailed(true)}
          />
        ) : null}
        {handout.html ? (
          <div className="handout-doc-body" dangerouslySetInnerHTML={{ __html: handout.html }} />
        ) : null}
      </article>
    </main>
  );
}
