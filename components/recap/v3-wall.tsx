"use client";
import { useEffect, useState } from "react";
import type { RecapStats } from "@/lib/recap";
import { t } from "@/lib/lang";

function Count({ to, yen }: { to: number; yen?: boolean }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0, t0 = 0;
    const tick = (now: number) => {
      if (!t0) t0 = now;
      const p = Math.min(1, (now - t0) / 700);
      setN(to * (1 - (1 - p) ** 3));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  if (yen) return <>¥{Math.round(n).toLocaleString("ja-JP")}</>;
  const whole = Number.isInteger(to);
  return <>{(whole ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString("ja-JP")}</>;
}

/** V3 — playful counter / stat-wall. Delete this file when another wins. */
export function RecapV3({ s, lang }: { s: RecapStats; lang: string }) {
  return (
    <div className="rv3">
      <p className="rv3-brand">Sayonara · {t("recap.title", lang)}</p>
      <ul className="rv3-wall">
        <li className="big"><b><Count to={s.people} /></b><span>{t("recap.people", lang)}</span></li>
        <li><b><Count to={s.avgItems} /></b><span>{t("recap.avg", lang)}</span></li>
        <li className="wide"><b><Count to={s.soldYen} yen /></b><span>{t("recap.sold", lang)}</span></li>
        <li className="wide home">
          <b><Count to={s.soldN} /><span className="rv3-slash">/</span>{s.totalN}</b>
          <span>{t("recap.home", lang)}</span>
        </li>
      </ul>
    </div>
  );
}
