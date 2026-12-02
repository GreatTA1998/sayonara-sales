"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import "./item-comments.css";
import { LoginMenu } from "@/components/soft-login";
import { ensureAuth } from "@/lib/fb";
import {
  COMMENT_MAX, commentFail, commentWaitMs, deleteComment, listenComments,
  postComment, type Comment, type CommentVia,
} from "@/lib/comments";
import { t, useLang } from "@/lib/lang";
import { notifyLine, notifyOwnerComment } from "@/lib/notify";
import { getCraigslistName, getFacebookName, getJimotyName, getLineUid, getName, subscribeAuth } from "@/lib/shop";

const NAME_KEY = "ss-cmt-name";
const DRAFT_KEY = "ss-cmt-draft";
const readName = () => { try { return localStorage.getItem(NAME_KEY) || ""; } catch { return ""; } };

export type CommentDraft = { shop: string; itemId: string; name: string; text: string };

export function readCommentDraft(): CommentDraft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null") as CommentDraft | null;
    if (!d || !d.shop || !d.itemId || !String(d.text || "").trim()) return null;
    return d;
  } catch { return null; }
}

export function writeCommentDraft(d: CommentDraft) {
  try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* ignore */ }
}

export function clearCommentDraft() {
  try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
}

const VIA_LBL: Record<CommentVia, [string, string]> = {
  line: ["LINE", "LINE"],
  jimoty: ["ジモティー", "Jimoty"],
  facebook: ["Facebook", "Facebook"],
  craigslist: ["Craigslist", "Craigslist"],
};

function currentSource() {
  const lineUid = (getLineUid() || "").trim();
  if (lineUid) return { via: "line" as const, lineUid };
  if (getJimotyName()) return { via: "jimoty" as const };
  if (getFacebookName()) return { via: "facebook" as const };
  if (getCraigslistName()) return { via: "craigslist" as const };
  return {};
}

/** Public Q&A under an item. Signed out, 「サインインして送信」 opens the shared login menu. */
export function ItemComments({ shop, itemId, isOwner, itemName = "" }: {
  shop: string; itemId: string; isOwner: boolean; itemName?: string;
}) {
  const lang = useLang();
  const known = useSyncExternalStore(subscribeAuth, getName, () => "");
  const lineUid = useSyncExternalStore(subscribeAuth, getLineUid, () => "");
  const ret = `/s/${shop}?item=${encodeURIComponent(itemId)}`;
  const [rows, setRows] = useState<Comment[] | null>(null);
  const [uid, setUid] = useState("");
  const [remembered, setRemembered] = useState(readName);
  const [login, setLogin] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => { setRemembered(readName()); }, []);
  useEffect(() => {
    let dead = false;
    void ensureAuth().then((u) => { if (!dead) setUid(u.uid); }).catch(() => {});
    return () => { dead = true; };
  }, []);
  useEffect(() => {
    setRows(null); setMsg("");
    return listenComments(shop, itemId, setRows, () => { setMsg(t("cmt.load", lang)); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop, itemId]);

  /** After「LINEでログインして送信」— post the preserved draft once, then clear. */
  useEffect(() => {
    const d = readCommentDraft();
    if (!d || d.shop !== shop || d.itemId !== itemId || !lineUid) return;
    const name = (getName() || d.name || "").trim();
    const body = d.text.trim();
    if (!name || !body) return;
    clearCommentDraft();
    setText(body);
    let dead = false;
    void (async () => {
      setBusy(true); setMsg("");
      try {
        const id = await postComment(shop, itemId, { name, text: body, seller: isOwner, src: currentSource() });
        if (dead) return;
        if (!isOwner && id) notifyOwnerComment(shop, { itemId, commentId: id });
        if (!getName()) {
          try { localStorage.setItem(NAME_KEY, name); } catch { /* ignore */ }
          setRemembered(name);
        }
        setText("");
      } catch (e) {
        if (!dead) { setText(body); setMsg(failMsg(e)); }
      } finally { if (!dead) setBusy(false); }
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop, itemId, lineUid]);

  const name = (known || remembered).trim();
  const identified = !!name;
  const hasText = !!text.trim();

  function failMsg(e: unknown) {
    const { key, code } = commentFail(e);
    const base = t(key, lang);
    return code ? `${base}（${code}）` : base;
  }

  async function send(asOwner = isOwner, name = (getName() || remembered).trim()) {
    if (!name || !hasText || busy) return;
    if (!asOwner && commentWaitMs(shop) > 0) { setMsg(t("cmt.wait", lang)); return; }
    setBusy(true); setMsg("");
    try {
      const id = await postComment(shop, itemId, { name, text, seller: asOwner, src: currentSource() });
      if (!asOwner && id) notifyOwnerComment(shop, { itemId, commentId: id });
      if (asOwner) notifyCommenters(rows || [], text);
      if (!known) {
        try { localStorage.setItem(NAME_KEY, name); } catch { /* ignore */ }
        setRemembered(name);
      }
      setText("");
    } catch (e) {
      setMsg(failMsg(e));
    } finally { setBusy(false); }
  }

  function notifyCommenters(list: Comment[], reply: string) {
    const seen = new Set<string>();
    const snippet = reply.trim().slice(0, 80);
    const url = typeof window !== "undefined" ? `${window.location.origin}/s/${shop}?item=${encodeURIComponent(itemId)}` : "";
    for (const c of list) {
      if (c.seller) continue;
      const to = (c.lineUid || "").trim();
      if (!to || seen.has(to)) continue;
      seen.add(to);
      notifyLine(to, "comment_reply", { items: itemName ? [itemName] : [], reason: snippet, url });
    }
  }

  function saveDraft() {
    writeCommentDraft({ shop, itemId, name, text: text.trim() });
  }

  async function del(id: string) {
    if (!window.confirm(t("cmt.delAsk", lang))) return;
    try { await deleteComment(shop, itemId, id); } catch (e) { setMsg(failMsg(e)); }
  }

  /** 5分前 / 3 hours ago / 1日前 — built-in Intl, no library. */
  const when = (ms: number) => {
    const m = Math.min(0, Math.round((ms - Date.now()) / 60000));
    const [n, u]: [number, Intl.RelativeTimeFormatUnit] = m > -60 ? [m, "minute"] : m > -1440 ? [Math.round(m / 60), "hour"] : [Math.round(m / 1440), "day"];
    return lang === "ja" ? new Intl.RelativeTimeFormat("ja").format(n, u).replace(/\s/g, "") : new Intl.RelativeTimeFormat("en").format(n, u);
  };

  return (
    <section className="cmt" aria-label={t("cmt.title", lang)}>
      <h3 className="cmt-h">{t("cmt.title", lang)}{rows?.length ? ` (${rows.length})` : ""}</h3>
      {rows === null ? (msg ? <p className="err">{msg}</p> : <p className="cmt-pending" aria-busy="true" />) : null}
      {rows && rows.length > 0 ? (
        <ul className="cmt-list">
          {rows.map((c) => (
            <li key={c.id} className={c.seller ? "cmt-row seller" : "cmt-row"}>
              <div className="cmt-meta">
                {c.seller ? <b>{c.name}</b> : <details className="cmt-name"><summary><b>{c.name}</b></summary>
                  <p className="menu-pop pane hint">{c.via ? `${VIA_LBL[c.via][lang === "ja" ? 0 : 1]}: ${c.name} · ` : ""}{t(c.lineUid ? "cmt.lineYes" : "cmt.lineNo", lang)}</p></details>}
                {c.seller ? <span className="cmt-tag">{t("cmt.seller", lang)}</span> : null}
                {c.via && !c.seller ? (
                  <span className={`cmt-via ${c.via}`} title={VIA_LBL[c.via][lang === "ja" ? 0 : 1]}>
                    {VIA_LBL[c.via][lang === "ja" ? 0 : 1]}
                  </span>
                ) : null}
                <span>{when(c.at)}</span>
                {isOwner || (uid && c.authorUid === uid) ? (
                  <button type="button" className="cmt-del" onClick={() => void del(c.id)}>{t("cmt.del", lang)}</button>
                ) : null}
              </div>
              <p className="cmt-txt">{c.text}</p>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="cmt-form">
        {identified ? <p className="cmt-who"><b>{name}</b>{lineUid ? <span className="cmt-via line">LINE</span> : null}</p> : null}
        <label className="float"><span>{t("cmt.ph", lang)}</span>
          <textarea className="grow" value={text} maxLength={COMMENT_MAX} rows={1} onChange={(e) => setText(e.target.value)} /></label>
        <div className="cmt-send">
          <p className={msg && rows ? "err" : "hint"} style={msg && rows ? { padding: 0 } : undefined}>{rows ? msg : ""}</p>
          <button type="button" disabled={!hasText || busy}
            onClick={() => (identified ? void send() : setLogin(true))}>{t(identified ? "cmt.post" : "cmt.login", lang)}</button>
        </div>
        {login ? <LoginMenu ret={ret} onNavigate={saveDraft} onClose={() => setLogin(false)} onDone={() => void send()} /> : null}
      </div>
    </section>
  );
}
