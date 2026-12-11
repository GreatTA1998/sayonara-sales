"use client";
import { useEffect, useMemo, useState } from "react";
import { isJa, t, useLang } from "@/lib/lang";
import { recapShareText, recapStats, type RecapClaim, type RecapItem } from "@/lib/recap";
import { useBodyScrollLock } from "@/components/snack";
import { RecapV1 } from "@/components/recap/v1-poster";
import { RecapV2 } from "@/components/recap/v2-stories";
import { RecapV3 } from "@/components/recap/v3-wall";
import "./recap.css";

export type RecapVar = 1 | 2 | 3;
const VARS: RecapVar[] = [1, 2, 3];

function readVar(): RecapVar {
  try {
    const n = Number(new URLSearchParams(location.search).get("v"));
    if (n === 1 || n === 2 || n === 3) return n;
  } catch { /* ignore */ }
  return 1;
}

/** Seller-only recap overlay. Variants are isolated for easy delete-after-pick. */
export function RecapSheet({
  items, claims, onClose, onCopied,
}: {
  items: RecapItem[]; claims: RecapClaim[];
  onClose: () => void; onCopied: (msg: string) => void;
}) {
  const lang = useLang();
  useBodyScrollLock(true);
  const [v, setV] = useState<RecapVar>(1);
  useEffect(() => { setV(readVar()); }, []);
  const s = useMemo(() => recapStats(items, claims), [items, claims]);

  function pick(n: RecapVar) {
    setV(n);
    try {
      const u = new URL(location.href);
      u.searchParams.set("v", String(n));
      history.replaceState(null, "", u);
    } catch { /* ignore */ }
  }

  async function share() {
    const text = recapShareText(s, isJa(lang));
    try {
      if (typeof navigator.share === "function") { await navigator.share({ text }); return; }
    } catch (e) { if ((e as { name?: string }).name === "AbortError") return; }
    try {
      await navigator.clipboard.writeText(text);
      onCopied(t("recap.copied", lang));
    } catch { onCopied(t("recap.copied", lang)); }
  }

  return (
    <div className="mask recap-mask" role="dialog" aria-modal="true" aria-label={t("recap.title", lang)}>
      <div className="recap-sheet">
        <header className="recap-h">
          <button type="button" className="recap-x" onClick={onClose} aria-label={t("recap.close", lang)}>×</button>
          <div className="recap-seg" role="tablist" aria-label="variant">
            {VARS.map((n) => (
              <button key={n} type="button" role="tab" aria-selected={v === n}
                className={v === n ? "on" : ""} onClick={() => pick(n)}>
                {t(`recap.v${n}`, lang)}
              </button>
            ))}
          </div>
        </header>
        <div className="recap-body">
          {v === 1 ? <RecapV1 s={s} lang={lang} /> : null}
          {v === 2 ? <RecapV2 s={s} lang={lang} /> : null}
          {v === 3 ? <RecapV3 s={s} lang={lang} /> : null}
        </div>
        <footer className="recap-f">
          <button type="button" className="cta go" onClick={() => void share()}>{t("recap.share", lang)}</button>
        </footer>
      </div>
    </div>
  );
}
