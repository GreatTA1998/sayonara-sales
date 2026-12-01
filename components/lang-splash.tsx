"use client";
import { useEffect, useState } from "react";
import { langLabel, offerLang, setLang, t, useNeedSplash } from "@/lib/lang";

/** Non-ja browsers with no ss-lang: a bubble pointing at My page (never blocks the page). */
export default function LangSplash() {
  const need = useNeedSplash();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready || !need) return null;

  const target = offerLang();
  const name = langLabel(target, target);
  return (
    <div className="menu-pop up pane lang-splash" role="status">
      <h2>{t("splash.msg", target, { lang: name })}</h2>
      <div className="lang-acts">
        <button type="button" className="cta go" onClick={() => setLang(target)}>{t("splash.yes", target, { lang: name })}</button>
        <button type="button" className="cta soft" onClick={() => setLang("ja")}>{t("splash.stay", target)}</button>
      </div>
      <p className="hint">{t("splash.note", target)}</p>
    </div>
  );
}
