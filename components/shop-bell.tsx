"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { LineLoginLink } from "@/components/line-oauth";
import { t, useLang } from "@/lib/lang";
import { getLineUid, subscribeAuth } from "@/lib/shop";

export type BellMode = "daily" | "batch5" | "";
const key = (shop: string) => `ss-bell-${shop}`;
export function getBell(shop: string): BellMode {
  try {
    const v = localStorage.getItem(key(shop));
    return v === "daily" || v === "batch5" ? v : "";
  } catch { return ""; }
}
export function setBell(shop: string, mode: BellMode) {
  try { if (mode) localStorage.setItem(key(shop), mode); else localStorage.removeItem(key(shop)); } catch { /* ignore */ }
}

/** Circular bell control next to checkout. LINE login unlocks notification cadence. */
export function ShopBell({ shop }: { shop: string }) {
  const lang = useLang();
  const lineUid = useSyncExternalStore(subscribeAuth, getLineUid, () => "");
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<BellMode>("");
  useEffect(() => { setMode(getBell(shop)); }, [shop]);

  const pick = (m: BellMode) => {
    if (!lineUid) return;
    const next = mode === m ? "" : m;
    setBell(shop, next);
    setMode(next);
  };
  const item = (m: BellMode, label: string) => (
    <button type="button" disabled={!lineUid} aria-pressed={mode === m} onClick={() => pick(m)}>{label}</button>
  );

  return (
    <span className="bell">
      <button type="button" className={`bell-btn${mode ? " on" : ""}`} aria-label={t("bell.aria", lang)}
        aria-expanded={open} aria-haspopup="menu" aria-pressed={!!mode} onClick={() => setOpen((v) => !v)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill={mode ? "currentColor" : "none"} stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8A6 6 0 1 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      </button>
      {open && (
        <>
          <button type="button" className="cal-away" aria-label="閉じる" tabIndex={-1} onClick={() => setOpen(false)} />
          <div className="menu-pop bell-pop" role="menu">
            {!lineUid ? <LineLoginLink ret={`/s/${shop}`}>{t("login.lineBtn", lang)}</LineLoginLink> : null}
            {item("daily", t("bell.daily", lang))}
            {item("batch5", t("bell.batch", lang))}
          </div>
        </>
      )}
    </span>
  );
}
