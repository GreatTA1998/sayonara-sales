"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import "./item-comments.css";
import { useLineLoginLink } from "@/components/line-oauth";
import { ensureAuth } from "@/lib/fb";
import {
  COMMENT_MAX, NAME_MAX, commentFail, commentWaitMs, deleteComment, listenComments,
  postComment, type Comment, type CommentVia,
} from "@/lib/comments";
import { t, useLang } from "@/lib/lang";
import { notifyLine, notifyOwnerComment } from "@/lib/notify";
import { getFacebookName, getJimotyName, getLineUid, getName, subscribeAuth } from "@/lib/shop";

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
};

function currentSource() {
  const lineUid = (getLineUid() || "").trim();
  if (lineUid) return { via: "line" as const, lineUid };
  if (getJimotyName()) return { via: "jimoty" as const };
  if (getFacebookName()) return { via: "facebook" as const };
  return {};
}

/**
 * Public Q&A under an item. LINE login is the primary path so commenters can be
 * notified of seller replies. A quiet guest send remains for Jimoty buyers.
 */
export function ItemComments({ shop, itemId, isOwner, itemName = "" }: {
  shop: string; itemId: string; isOwner: boolean; itemName?: string;
}) {
  const lang = useLang();
  const known = useSyncExternalStore(subscribeAuth, getName, () => "");
  const lineUid = useSyncExternalStore(subscribeAuth, getLineUid, () => "");
  const login = useLineLoginLink(`/s/${shop}?item=${encodeURIComponent(itemId)}`);
  const [rows, setRows] = useState<Comment[] | null>(null);
  const [uid, setUid] = useState("");
  const [guest, setGuest] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => { setGuest(readName()); }, []);
  useEffect(() => {
    let dead = false;
    void ensureAuth().then((u) => { if (!dead) setUid(u.uid); }).catch(() => {});
    return () => { dead = true; };
  }, []);
  useEffect(() => {
    setRows(null); setMsg("");
    return listenComments(shop, itemId, setRows, () => { setRows([]); setMsg(t("cmt.load", lang)); });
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
    setGuest((g) => g || d.name);
    let dead = false;
    void (async () => {
      setBusy(true); setMsg("");
      try {
        const id = await postComment(shop, itemId, { name, text: body, seller: isOwner, src: currentSource() });
        if (dead) return;
        if (!isOwner && id) notifyOwnerComment(shop, { itemId, commentId: id });
        if (!getName()) { try { localStorage.setItem(NAME_KEY, name); } catch { /* ignore */ } }
        setText("");
      } catch (e) {
        if (!dead) { setText(body); setMsg(failMsg(e)); }
      } finally { if (!dead) setBusy(false); }
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop, itemId, lineUid]);

  const name = (known || guest).trim();
  const hasText = !!text.trim();
  const canGuest = !!name && hasText && !busy;
  const canLineGo = hasText && !busy;

  function failMsg(e: unknown) {
    const { key, code } = commentFail(e);
    const base = t(key, lang);
    return code ? `${base}（${code}）` : base;
  }

  async function send(asOwner = isOwner) {
    if (!canGuest) {
      if (hasText && !name) setMsg(t("cmt.needName", lang));
      return;
    }
    if (!asOwner && commentWaitMs(shop) > 0) { setMsg(t("cmt.wait", lang)); return; }
    setBusy(true); setMsg("");
    try {
      const id = await postComment(shop, itemId, { name, text, seller: asOwner, src: currentSource() });
      if (!asOwner && id) notifyOwnerComment(shop, { itemId, commentId: id });
      if (asOwner) notifyCommenters(rows || [], text);
      if (!known) { try { localStorage.setItem(NAME_KEY, name); } catch { /* ignore */ } }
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

  function saveDraftAndGo() {
    if (!canLineGo) return;
    writeCommentDraft({ shop, itemId, name, text: text.trim() });
    login.onClick();
  }

  async function del(id: string) {
    if (!window.confirm(t("cmt.delAsk", lang))) return;
    try { await deleteComment(shop, itemId, id); } catch (e) { setMsg(failMsg(e)); }
  }

  const when = (ms: number) =>
    new Date(ms).toLocaleString(lang === "ja" ? "ja-JP" : "en-US",
      { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <section className="cmt" aria-label={t("cmt.title", lang)}>
      <h3 className="cmt-h">{t("cmt.title", lang)}{rows?.length ? ` (${rows.length})` : ""}</h3>
      {rows && rows.length === 0 && !msg ? <p className="hint">{t("cmt.empty", lang)}</p> : null}
      {rows && rows.length > 0 ? (
        <ul className="cmt-list">
          {rows.map((c) => (
            <li key={c.id} className={c.seller ? "cmt-row seller" : "cmt-row"}>
              <div className="cmt-meta">
                <b>{c.name}</b>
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
        {!isOwner ? <p className="cmt-line-hint">{t("cmt.lineHint", lang)}</p> : null}
        {!known ? (
          <input value={guest} maxLength={NAME_MAX} placeholder={t("cmt.name", lang)} aria-label={t("cmt.name", lang)}
            autoComplete="nickname" onChange={(e) => setGuest(e.target.value)} />
        ) : null}
        <textarea value={text} maxLength={COMMENT_MAX} placeholder={t("cmt.ph", lang)} aria-label={t("cmt.ph", lang)}
          rows={2} onChange={(e) => setText(e.target.value)} />
        {isOwner ? (
          <div className="cmt-send">
            <p className={msg ? "err" : "hint"} style={msg ? { padding: 0 } : undefined}>{msg}</p>
            <button type="button" disabled={!canGuest} onClick={() => void send(true)}>{t("cmt.post", lang)}</button>
          </div>
        ) : lineUid ? (
          <div className="cmt-send">
            <p className={msg ? "err" : "hint"} style={msg ? { padding: 0 } : undefined}>{msg}</p>
            <span className="cmt-line-mark">LINE</span>
            <button type="button" disabled={!canGuest} onClick={() => void send(false)}>{t("cmt.post", lang)}</button>
          </div>
        ) : (
          <div className="cmt-send-col">
            {msg ? <p className="err" style={{ padding: 0 }}>{msg}</p> : null}
            <a className="cta line" href={canLineGo ? login.href : undefined}
              aria-disabled={!canLineGo} aria-label={t("cmt.linePost", lang)}
              onClick={(e) => { if (!canLineGo) { e.preventDefault(); return; } saveDraftAndGo(); }}>
              {t("cmt.linePost", lang)}
            </a>
            <button type="button" className="cmt-guest" disabled={busy || !hasText}
              onClick={() => void send(false)}>{t("cmt.guestPost", lang)}</button>
          </div>
        )}
      </div>
    </section>
  );
}
