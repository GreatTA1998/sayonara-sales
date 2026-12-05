/** Hard LINE Login (OAuth). Soft Jimoty/LINE names work without channel secrets. */
import { abortAfter } from "./abort";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { SITE_URL } from "./site";

export const STATE_COOKIE = "ss-line-oauth-state";
export const SESS_COOKIE = "ss-line-sess";
export const RET_COOKIE = "ss-line-oauth-ret";
/** Soft shop id at OAuth start → signed into session for durable restore. */
export const SHOP_COOKIE = "ss-line-oauth-shop";

export type LineSess = { uid: string; name: string; exp: number; shop?: string };

/** Signed OAuth `state`: carries return path + shop hint so the callback works even when
 *  the browser that finishes login is not the one that started it (iOS LINE app / in-app
 *  browser / SFSafariViewController hand-off drops first-party cookies). */
export type LineState = { n: string; ret: string; shop?: string; exp: number };

/** dig5 or reserved elton — keep in sync with lib/shop isShop. */
export const safeShop = (raw: string | null | undefined) => {
  const s = (raw || "").trim();
  return /^\d{5}$/.test(s) || s === "elton" ? s : "";
};

/** Durable hard session (90d). Tradeoff: longer cookie lifetime if device shared. */
export const SESS_MAX_AGE = 90 * 24 * 3600;

export const lineConfigured = () =>
  !!(process.env.LINE_CHANNEL_ID?.trim() && process.env.LINE_CHANNEL_SECRET?.trim());

/** Public origin from request host (beta / apex / vercel.app each get their own). */
export const requestOrigin = (req: Request) => {
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(",")[0].trim();
  if (host) return `${(req.headers.get("x-forwarded-proto") || "https").split(",")[0].trim() || "https"}://${host}`;
  try { return new URL(req.url).origin; } catch { return SITE_URL; }
};

export const callbackUrl = (req: Request) => `${requestOrigin(req)}/api/auth/line/callback`;

export const safeReturn = (raw: string | null | undefined) => {
  const s = (raw || "/").trim();
  if (!s.startsWith("/") || s.startsWith("//")) return "/";
  return s.slice(0, 200);
};

const secret = () => process.env.LINE_CHANNEL_SECRET || "dev";

export const newState = () => randomBytes(16).toString("hex");

const sign = (body: string) => createHmac("sha256", secret()).update(body).digest("base64url");

export const signState = (s: LineState) => {
  const body = Buffer.from(JSON.stringify(s)).toString("base64url");
  return `${body}.${sign(body)}`;
};

/** Verify HMAC + expiry. Cookie-independent. */
export const readState = (raw: string | undefined | null): LineState | null => {
  if (!raw) return null;
  const [body, sig] = raw.split(".");
  if (!body || !sig) return null;
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(sign(body));
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as LineState;
    if (!s?.n || !s.exp || Date.now() > s.exp) return null;
    return s;
  } catch { return null; }
};

export type OwnedShop = { status: "found" | "none" | "error"; shop: string; all: string[] };

/**
 * Server-side lookup of the shop stamped with this LINE userId (shops.ownerLineUid), via
 * Firestore REST (shops are publicly readable). Independent of the browser's Firestore
 * SDK/IndexedDB, which is flaky on iOS WebKit. "error" ≠ "none": callers must never
 * mint a new shop on "error".
 */
export async function lookupOwnedShop(uid: string): Promise<OwnedShop> {
  const err: OwnedShop = { status: "error", shop: "", all: [] };
  if (!uid) return err;
  const pid = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || "sayonara-sales";
  const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  try {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents:runQuery${key ? `?key=${encodeURIComponent(key)}` : ""}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        signal: abortAfter(3500),
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "shops" }],
            where: { fieldFilter: { field: { fieldPath: "ownerLineUid" }, op: "EQUAL", value: { stringValue: uid } } },
            limit: 5,
          },
        }),
      },
    );
    if (!res.ok) return err;
    const rows = (await res.json()) as { document?: { name?: string } }[];
    if (!Array.isArray(rows)) return err;
    const all = rows
      .map((r) => safeShop(r.document?.name?.split("/").pop()))
      .filter(Boolean);
    if (!all.length) return { status: "none", shop: "", all: [] };
    // Several stamped shops (should not happen): reserved elton wins, else lowest id.
    const shop = all.includes("elton") ? "elton" : [...all].sort()[0];
    return { status: "found", shop, all };
  } catch { return err; }
}

export const signSess = (s: LineSess) => {
  const body = Buffer.from(JSON.stringify(s)).toString("base64url");
  const sig = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
};

export const readSess = (raw: string | undefined | null): LineSess | null => {
  if (!raw) return null;
  const [body, sig] = raw.split(".");
  if (!body || !sig) return null;
  const expect = sign(body);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expect);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch { return null; }
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as LineSess;
    if (!s?.uid || !s?.name || !s.exp || Date.now() > s.exp) return null;
    return s;
  } catch { return null; }
};

export const authorizeUrl = (state: string, redirectUri: string) => {
  const q = new URLSearchParams({
    response_type: "code",
    client_id: process.env.LINE_CHANNEL_ID!.trim(),
    redirect_uri: redirectUri,
    state,
    scope: "profile openid",
    ui_locales: "ja",
    // Friend checkbox at login (Messaging OA linked to same Login provider).
    bot_prompt: "normal",
  });
  return `https://access.line.me/oauth2/v2.1/authorize?${q}`;
};

/**
 * One LINE login attempt: signed (cookie-independent) state + the final authorize URL.
 * Shared by /api/auth/line (redirect fallback) and /api/auth/line/url (pre-signed href so the
 * button can be a plain top-level <a> straight to access.line.me → iOS can hand off to the
 * LINE app via universal link).
 */
export function buildLogin(req: Request, ret: string, shop: string) {
  const nonce = newState();
  const state = signState({ n: nonce, ret, ...(shop ? { shop } : {}), exp: Date.now() + 600_000 });
  return { nonce, url: authorizeUrl(state, callbackUrl(req)) };
}

/** Messaging API long-lived token (Vercel only). Missing → push no-ops. */
export const messagingToken = () => process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim() || "";
export const lineUidOk = (to: string) => /^U[0-9a-f]{32}$/i.test(to);


/** Path ids for item / comment docs (Firestore auto-ids and our `i` + alnum keys). */
export const safeDocId = (raw: string | null | undefined) => {
  const s = (raw || "").trim();
  return /^[A-Za-z0-9_-]{1,80}$/.test(s) ? s : "";
};

/** Shop item deep link that opens the detail sheet. */
export const itemPagePath = (shop: string, itemId: string) => {
  const s = safeShop(shop), i = safeDocId(itemId);
  return s && i ? `/s/${s}?item=${encodeURIComponent(i)}` : "";
};

export function clipComment(raw: string, n = 60) {
  const t = String(raw || "").replace(/\s+/g, " ").trim();
  return t.length <= n ? t : `${t.slice(0, n).trimEnd()}…`;
}

/** Idempotency key for a push. HMAC so a client cannot pre-create the log doc. */
export const linePushLogKey = (kind: string, ...parts: string[]) =>
  createHmac("sha256", secret()).update([kind, ...parts].join("\n")).digest("hex");

function firestoreUrl(path: string) {
  const pid = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || "sayonara-sales";
  const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  const segs = path.split("/").filter(Boolean).map(encodeURIComponent).join("/");
  return `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/${segs}${key ? `?key=${encodeURIComponent(key)}` : ""}`;
}

function fieldsOf(raw: { fields?: Record<string, Record<string, unknown>> } | null) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw?.fields || {})) {
    if (!v || typeof v !== "object") continue;
    if ("stringValue" in v) out[k] = v.stringValue;
    else if ("booleanValue" in v) out[k] = v.booleanValue;
    else if ("integerValue" in v) out[k] = Number(v.integerValue);
    else if ("nullValue" in v) out[k] = null;
  }
  return out;
}

/** Public Firestore doc, REST. Empty object if missing. */
export async function readPublicDoc(path: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(firestoreUrl(path), { cache: "no-store", signal: abortAfter(3500) });
    if (!res.ok) return null;
    return fieldsOf(await res.json() as { fields?: Record<string, Record<string, unknown>> });
  } catch { return null; }
}

/** Public shop doc → ownerLineUid. Empty if missing, unreadable, or not a LINE uid. */
export async function shopOwnerLineUid(shopRaw: string): Promise<string> {
  const shop = safeShop(shopRaw);
  if (!shop) return "";
  const doc = await readPublicDoc(`shops/${shop}`);
  const uid = String(doc?.ownerLineUid || "").trim();
  return lineUidOk(uid) ? uid : "";
}

export type LoadedComment = {
  name: string; text: string; seller: boolean; authorUid: string;
  itemName: string; ownerUid: string;
};

/** Public comment + item + shop, for owner notify. Null if the comment does not exist. */
export async function loadShopComment(shopRaw: string, itemRaw: string, commentRaw: string): Promise<LoadedComment | null> {
  const shop = safeShop(shopRaw), itemId = safeDocId(itemRaw), commentId = safeDocId(commentRaw);
  if (!shop || !itemId || !commentId) return null;
  const [comment, item, shopDoc] = await Promise.all([
    readPublicDoc(`shops/${shop}/items/${itemId}/comments/${commentId}`),
    readPublicDoc(`shops/${shop}/items/${itemId}`),
    readPublicDoc(`shops/${shop}`),
  ]);
  if (!comment) return null;
  const text = String(comment.text || "").trim();
  const name = String(comment.name || "").trim();
  if (!text && !name) return null;
  return {
    name, text, seller: comment.seller === true,
    authorUid: String(comment.authorUid || "").trim(),
    itemName: String(item?.name || "").trim(),
    ownerUid: String(shopDoc?.ownerUid || "").trim(),
  };
}


export type LinePushKind = "confirm" | "decline" | "reschedule" | "waitlist" | "wait_open" | "request" | "comment_reply" | "comment";

/** JP OA templates. Soft-fail callers treat skipped as ok. */
export function linePushText(
  kind: LinePushKind,
  p: { day?: string; slot?: string; code?: string; reason?: string; buyer?: string; items?: string[]; url?: string; note?: string } = {},
) {
  // Legacy "10:00–10:15" and custom "10:30" both read as a single HH:mm.
  const hhmm = (p.slot || "").match(/^(\d{1,2}):(\d{2})/);
  const slot = hhmm ? `${hhmm[1].padStart(2, "0")}:${hhmm[2]}` : (p.slot || "");
  const when = [p.day, slot].filter(Boolean).join(" ");
  if (kind === "request") {
    const buyer = (p.buyer || "").trim() || "お客さま";
    const items = (p.items || []).map((x) => String(x).trim()).filter(Boolean);
    const goods = !items.length ? "" : items.length === 1 ? items[0]! : `${items[0]} ほか${items.length - 1}点`;
    const who = goods ? `${buyer} · ${goods}` : buyer;
    const url = (p.url || "").trim();
    const note = (p.note || "").trim().replace(/\s+/g, " ").slice(0, 200);
    return ["【サヨナラセール】新しい引き取り依頼", who, when, note && `備考：${note}`, url].filter(Boolean).join("\n");
  }
  if (kind === "confirm") {
    return `【サヨナラセール】受取が確定しました。\n${when}${p.code ? `\n受付コード ${p.code}` : ""}`.trim();
  }
  if (kind === "reschedule") return `【サヨナラセール】受取日程が変更されました。\n${when}`.trim();
  if (kind === "waitlist") return "【サヨナラセール】キャンセル待ちに登録しました。空きが出たらお知らせします。";
  if (kind === "wait_open") return "【サヨナラセール】キャンセルが出ました。ショップページでご確認ください。";
  if (kind === "comment_reply") {
    const item = (p.items || []).map((x) => String(x).trim()).filter(Boolean)[0] || "";
    const snippet = (p.reason || "").trim();
    const url = (p.url || "").trim();
    return ["【サヨナラセール】出品者から返信がありました", item, snippet && `「${snippet}」`, url].filter(Boolean).join("\n");
  }
  if (kind === "comment") {
    const name = (p.buyer || "").trim() || "お客さま";
    const snippet = clipComment(p.reason || "");
    const item = (p.items || []).map((x) => String(x).trim()).filter(Boolean)[0] || "";
    const url = (p.url || "").trim();
    const who = snippet ? `${name}：${snippet}` : name;
    return ["【サヨナラセール】新しいコメント", who, item, url].filter(Boolean).join("\n");
  }
  const reason = (p.reason || "").trim();
  return reason || "【サヨナラセール】今回はご案内できませんでした。";
}

/** POST /v2/bot/message/push. No token or bad uid → skipped (site still works). */
export async function pushLine(to: string, text: string): Promise<{ ok: boolean; skipped?: boolean }> {
  const token = messagingToken();
  if (!token || !lineUidOk(to) || !text.trim()) return { ok: true, skipped: true };
  try {
    const res = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ to, messages: [{ type: "text", text: text.slice(0, 5000) }] }),
    });
    if (!res.ok) return { ok: false };
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function exchangeCode(code: string, redirectUri: string) {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: process.env.LINE_CHANNEL_ID!.trim(),
    client_secret: process.env.LINE_CHANNEL_SECRET!.trim(),
  });
  const res = await fetch("https://api.line.me/oauth2/v2.1/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`token ${res.status}`);
  return (await res.json()) as { access_token: string };
}

export async function fetchProfile(accessToken: string) {
  const res = await fetch("https://api.line.me/v2/profile", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`profile ${res.status}`);
  const p = (await res.json()) as { userId: string; displayName: string };
  if (!p.userId || !p.displayName) throw new Error("bad profile");
  return p;
}

export const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});
