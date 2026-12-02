"use client";
import { useEffect, useState } from "react";
import type { SnackKind } from "@/components/snack";
import { calendarLink, calSyncOn, gcalOn } from "@/lib/live";
import { t, useLang } from "@/lib/lang";

const token = async (shop: string) => (await calendarLink(shop)).match(/([0-9a-f]{32})\.ics/)?.[1] || "";

/**
 * The 引き取り予定 calendar pill. Until the server has Google OAuth configured it is just the subscribe-link pill;
 * after that it opens a two-option menu (Google auto-sync, or the link), and shows "connected" once linked.
 */
export function CalSync({ shop, onSubscribe, show }: { shop: string; onSubscribe: () => void; show: (m: string, k: SnackKind) => void }) {
  const lang = useLang();
  const [on, setOn] = useState(false);
  const [linked, setLinked] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    void gcalOn().then(setOn);
    void calSyncOn(shop).then(setLinked).catch(() => undefined);
    const q = new URLSearchParams(location.search).get("gcal");
    if (q) {
      show(q === "1" ? t("cal.ok", lang) : "失敗しました", q === "1" ? "ok" : "err");
      history.replaceState(null, "", location.pathname);
    }
  }, [shop]); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = async () => { location.href = `/api/gcal/connect?t=${await token(shop)}`; };
  const disconnect = async () => {
    setMenu(false);
    const r = await fetch("/api/gcal/disconnect", { method: "POST", body: JSON.stringify({ t: await token(shop) }) }).catch(() => null);
    if (r?.ok) setLinked(false); else show("失敗しました", "err");
  };
  const item = (title: string, sub: string, go: () => void, cls = "") => (
    <button type="button" className={cls} onClick={() => { setMenu(false); go(); }}><b>{title}</b>{sub && <small>{sub}</small>}</button>
  );

  return (
    <>
      <button type="button" className="cal-add" onClick={() => (on ? setMenu((v) => !v) : onSubscribe())}>
        {linked ? <i className="cal-dot" aria-hidden="true" /> : (
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="1.5" y="3" width="13" height="11.5" rx="2" stroke="currentColor" strokeWidth="1.25"/><path d="M1.5 6.5h13M5 1.5v3M11 1.5v3" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round"/></svg>
        )}
        {t(linked ? "cal.on" : "cal.add", lang)}
      </button>
      {menu && (
        <>
          <button type="button" className="cal-away" aria-label="閉じる" tabIndex={-1} onClick={() => setMenu(false)} />
          <div className="menu-pop cal-pop">
            {linked ? item(t("cal.off", lang), "", () => void disconnect(), "danger") : (
              <>
                {item(t("cal.sync", lang), t("cal.sync.d", lang), () => void connect())}
                {item(t("cal.sub", lang), t("cal.sub.d", lang), onSubscribe)}
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}
