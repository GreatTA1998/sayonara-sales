"use client";
/**
 * Public item comments: shops/{shop}/items/{item}/comments/{id}.
 * Anyone can read. Posting needs Firebase auth (anonymous is fine) plus a name.
 * `seller` is only accepted by rules from the shop owner (canAdmin).
 * Per-uid cooldown lives in shops/{shop}/commentMeta/{uid}, written in the same batch.
 * Optional `via` / `lineUid` record how the author signed in (LINE OAuth, Jimoty, Facebook).
 */
import {
  collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, writeBatch,
  deleteDoc, type Unsubscribe,
} from "firebase/firestore";
import { ensureAuth, getDb } from "./fb";
import { parseShop } from "./store";

export const COMMENT_MAX = 500;
export const NAME_MAX = 40;
export const COMMENT_COOLDOWN_S = 15;
export const COMMENT_LAST_KEY = (shop: string) => `ss-cmt-last:${shop}`;

export type CommentVia = "line" | "jimoty" | "facebook" | "craigslist";

export type Comment = {
  id: string; name: string; text: string; seller: boolean; authorUid: string; at: number;
  via?: CommentVia; lineUid?: string;
};

export type CommentSource = { via?: CommentVia; lineUid?: string };

export function commentLastAt(shop: string): number {
  try { return Number(localStorage.getItem(COMMENT_LAST_KEY(shop)) || 0) || 0; }
  catch { return 0; }
}

export function stampCommentLast(shop: string, at = Date.now()) {
  try { localStorage.setItem(COMMENT_LAST_KEY(shop), String(at)); } catch { /* ignore */ }
}

export function commentWaitMs(shop: string, now = Date.now()) {
  return COMMENT_COOLDOWN_S * 1000 - (now - commentLastAt(shop));
}

/** Map a Firestore/Auth error to a specific key + raw code for the UI. */
export function commentFail(e: unknown): { key: "cmt.deny" | "cmt.auth" | "cmt.net" | "cmt.fail"; code: string } {
  const err = e as { code?: string; message?: string; name?: string };
  const code = String(err?.code || "");
  const msg = String(err?.message || e || "");
  const name = String(err?.name || "");
  const blob = `${code} ${msg} ${name}`.toLowerCase();
  if (code.endsWith("permission-denied") || blob.includes("permission-denied") || blob.includes("insufficient permissions")) {
    return { key: "cmt.deny", code: code || "permission-denied" };
  }
  if (
    blob.includes("auth/") || blob.includes("unauthenticated") || blob.includes("unauth")
    || blob.includes("network-request-failed") && blob.includes("auth")
  ) {
    return { key: "cmt.auth", code: code || "auth" };
  }
  if (
    name === "AbortError" || blob.includes("abort") || blob.includes("unavailable")
    || blob.includes("network") || blob.includes("offline") || blob.includes("failed to fetch")
  ) {
    return { key: "cmt.net", code: code || name || "network" };
  }
  if (msg === "empty") return { key: "cmt.fail", code: "empty" };
  return { key: "cmt.fail", code: code || msg.slice(0, 80) };
}

export function listenComments(
  shopRaw: string, itemId: string, onRows: (rows: Comment[]) => void, onErr?: (e: Error) => void,
): Unsubscribe {
  const shop = parseShop(shopRaw);
  const q = query(
    collection(getDb(), "shops", shop, "items", itemId, "comments"),
    orderBy("at", "desc"), limit(100),
  );
  return onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
    if (snap.metadata.fromCache && snap.empty) return; // not yet resolved
    const rows = snap.docs.map((d) => {
      const x = d.data({ serverTimestamps: "estimate" });
      const at = typeof x.at?.toMillis === "function" ? x.at.toMillis() : Date.now();
      const via = x.via === "line" || x.via === "jimoty" || x.via === "facebook" || x.via === "craigslist" ? x.via as CommentVia : undefined;
      const lineUid = typeof x.lineUid === "string" && x.lineUid ? x.lineUid : undefined;
      return {
        id: d.id, name: String(x.name || ""), text: String(x.text || ""),
        seller: x.seller === true, authorUid: String(x.authorUid || ""), at,
        ...(via ? { via } : {}),
        ...(lineUid ? { lineUid } : {}),
      };
    });
    onRows(rows.reverse());
  }, (e) => onErr?.(e));
}

function isDenied(e: unknown) {
  return commentFail(e).key === "cmt.deny";
}

function sourceFields(src?: CommentSource) {
  const out: CommentSource = {};
  if (src?.via === "line" || src?.via === "jimoty" || src?.via === "facebook" || src?.via === "craigslist") out.via = src.via;
  if (src?.lineUid && src.lineUid.length <= 40) out.lineUid = src.lineUid;
  return out;
}

export async function postComment(
  shopRaw: string, itemId: string, input: { name: string; text: string; seller: boolean; src?: CommentSource },
): Promise<string> {
  const shop = parseShop(shopRaw);
  const name = input.name.trim().slice(0, NAME_MAX);
  const text = input.text.trim().slice(0, COMMENT_MAX);
  if (!name || !text) throw new Error("empty");
  const user = await ensureAuth();
  const db = getDb();
  const ref = doc(collection(db, "shops", shop, "items", itemId, "comments"));
  const extra = sourceFields(input.src);
  const write = async (seller: boolean, fields: CommentSource) => {
    const batch = writeBatch(db);
    batch.set(doc(db, "shops", shop, "commentMeta", user.uid), { at: serverTimestamp() });
    batch.set(ref, { authorUid: user.uid, name, text, seller, at: serverTimestamp(), ...fields });
    await batch.commit();
  };
  try { await write(input.seller, extra); }
  catch (e) {
    // Old rules (no via/lineUid): retry without source fields, don't lose the comment.
    if (Object.keys(extra).length && isDenied(e)) {
      try { await write(input.seller, {}); }
      catch (e2) {
        if (input.seller && isDenied(e2)) await write(false, {});
        else throw e2;
      }
    } else if (input.seller && isDenied(e)) {
      try { await write(false, extra); }
      catch (e2) {
        if (Object.keys(extra).length && isDenied(e2)) await write(false, {});
        else throw e2;
      }
    } else throw e;
  }
  stampCommentLast(shop);
  return ref.id;
}

export async function deleteComment(shopRaw: string, itemId: string, id: string) {
  await ensureAuth();
  await deleteDoc(doc(getDb(), "shops", parseShop(shopRaw), "items", itemId, "comments", id));
}
