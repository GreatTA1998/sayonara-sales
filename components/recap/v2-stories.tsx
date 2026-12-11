"use client";
import { useState } from "react";
import type { RecapStats } from "@/lib/recap";
import { t } from "@/lib/lang";

/** V2 — tap-through Wrapped-style slides. Delete this file when another wins. */
export function RecapV2({ s, lang }: { s: RecapStats; lang: string }) {
  const [i, setI] = useState(0);
  const yen = `¥${s.soldYen.toLocaleString("ja-JP")}`;
  const slides = [
    { k: "people", n: String(s.people), l: t("recap.people", lang) },
    { k: "avg", n: String(s.avgItems), l: t("recap.avg", lang) },
    { k: "sold", n: yen, l: t("recap.sold", lang) },
    { k: "home", n: t("recap.homeN", lang, { sold: s.soldN, total: s.totalN }), l: t("recap.home", lang) },
  ];
  const cur = slides[i]!;
  const next = () => setI((x) => (x + 1) % slides.length);
  return (
    <button type="button" className={`rv2 tone-${cur.k}`} onClick={next} aria-label={t("recap.tap", lang)}>
      <div className="rv2-bars" aria-hidden="true">
        {slides.map((_, n) => <i key={n} className={n <= i ? "on" : ""} />)}
      </div>
      <p className="rv2-brand">Sayonara</p>
      <p className="rv2-n">{cur.n}</p>
      <p className="rv2-l">{cur.l}</p>
      <p className="rv2-hint">{t("recap.tap", lang)}</p>
    </button>
  );
}
