"use client";
import type { RecapStats } from "@/lib/recap";
import { t } from "@/lib/lang";

/** V1 — single bold shareable poster card. Delete this file when another wins. */
export function RecapV1({ s, lang }: { s: RecapStats; lang: string }) {
  const yen = `¥${s.soldYen.toLocaleString("ja-JP")}`;
  return (
    <article className="rv1">
      <img className="rv1-sun" src="/sun-logo.png" alt="" width={56} height={29} />
      <p className="rv1-brand">Sayonara</p>
      <h2 className="rv1-h">{t("recap.title", lang)}</h2>
      <ul className="rv1-grid">
        <li><b>{s.people}</b><span>{t("recap.people", lang)}</span></li>
        <li><b>{s.avgItems}</b><span>{t("recap.avg", lang)}</span></li>
        <li className="wide"><b>{yen}</b><span>{t("recap.sold", lang)}</span></li>
        <li className="wide">
          <b>{t("recap.homeN", lang, { sold: s.soldN, total: s.totalN })}</b>
          <span>{t("recap.home", lang)}</span>
        </li>
      </ul>
    </article>
  );
}
