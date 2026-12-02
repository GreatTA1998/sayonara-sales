"use client";
import { useState } from "react";
import { LineLoginLink } from "@/components/line-oauth";
import { Seg } from "@/components/photo-listing";
import { t, useLang } from "@/lib/lang";
import { softLogin } from "@/lib/shop";

type Mode = "craigslist" | "facebook" | "line" | "jimoty";
type Props = {
  /** After nickname OK (soft login). LINE resumes via onNavigate's saved pending action. */
  onDone?: (id: string) => void;
  /** Runs right before the LINE hop: save the pending action (draft, claim, …). */
  onNavigate?: () => void;
  ret?: string;
};

/** The one login UI (navbar, comments, checkout, claim): LINE → or → platform nickname + OK. */
export function SoftLoginForm({ onDone, onNavigate, ret }: Props) {
  const lang = useLang();
  const [mode, setMode] = useState<Mode>("craigslist");
  const [nick, setNick] = useState("");
  const [err, setErr] = useState("");
  return (
    <form className="soft-login"
      onSubmit={(e) => {
        e.preventDefault();
        const n = nick.trim();
        if (!n || mode === "jimoty") return;
        const id = softLogin("", mode === "line" ? n : "", mode === "facebook" ? n : "", mode === "craigslist" ? n : "");
        if (id === null) { setErr(t("login.lineNeed", lang)); return; }
        setErr(""); setNick("");
        onDone?.(id);
      }}>
      <h3>{t("login.title", lang)}</h3>
      <LineLoginLink ret={ret} onNavigate={onNavigate}>{t("login.lineBtn", lang)}</LineLoginLink>
      <p className="or" role="separator">{t("login.or", lang)}</p>
      <p className="hint">{t("login.hint", lang)}</p>
      <Seg label={t("login.seg", lang)} value={mode} onPick={(v) => setMode(v as Mode)}
        opts={[["craigslist", t("login.craigslist", lang)], ["facebook", t("login.facebook", lang)], ["line", t("login.line", lang)], ["jimoty", t("login.jimoty", lang)]]} />
      {mode === "jimoty" ? <p className="hint">{t("login.jimotyNote", lang)}</p> : (
      <div className="jm-row">
        <input value={nick} onChange={(e) => setNick(e.target.value)} autoComplete="nickname"
          placeholder={t("login.nick", lang)} aria-label={t("login.nick", lang)} />
        <button type="submit" className="cta go" disabled={!nick.trim()}>OK</button>
      </div>
      )}
      {err ? <p className="sw">{err}</p> : null}
    </form>
  );
}

/** Action-triggered login: the same form in a modal. Closes itself on nickname OK. */
export function LoginMenu({ onClose, onDone, ...p }: Props & { onClose: () => void }) {
  return (
    <div className="mask" role="dialog" aria-modal="true" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="sheet login-menu" onClick={(e) => e.stopPropagation()}>
        <SoftLoginForm {...p} onDone={(id) => { onClose(); onDone?.(id); }} />
      </div>
    </div>
  );
}
