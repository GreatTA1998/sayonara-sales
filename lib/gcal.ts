import { collection, doc, getDoc, getDocs, setDoc, type Firestore } from "firebase/firestore";
import { pickups } from "./cal";
import { serverDb, shopStore } from "./fb-server";

/** Optional Google Calendar sync. Inert (every entry point 404s / no-ops) until all three env vars exist. */
export const gcalOn = () => !!(process.env.GCAL_CLIENT_ID && process.env.GCAL_CLIENT_SECRET && process.env.GCAL_TOKEN_KEY);
export const GCAL_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
export const CAL_NAME = "サヨナラ 引き取り";
const API = "https://www.googleapis.com/calendar/v3";

async function key() {
  const k = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(process.env.GCAL_TOKEN_KEY || ""));
  return crypto.subtle.importKey("raw", k, "AES-GCM", false, ["encrypt", "decrypt"]);
}
/** AES-GCM, random 12-byte IV prepended, base64url. */
export async function seal(text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(text));
  return Buffer.concat([iv, new Uint8Array(ct)]).toString("base64url");
}
export async function unseal(blob: string) {
  const b = Buffer.from(blob, "base64url");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, await key(), b.subarray(12)));
}

const B32 = "0123456789abcdefghijklmnopqrstuv";
/** Google event ids allow only a–v and 0–9 (base32hex). Deterministic per claim, so retries never duplicate. */
export function eventId(claimId: string) {
  const bits = Array.from(Buffer.from(claimId), (b) => b.toString(2).padStart(8, "0")).join("");
  let out = "sayo";
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  return out;
}

const jst = (ms: number) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 19) + "+09:00";
type Pickup = ReturnType<typeof pickups>[number];
const body = (p: Pickup) => ({
  summary: p.title, description: p.description, location: p.location || undefined, status: "confirmed",
  start: { dateTime: jst(p.start), timeZone: "Asia/Tokyo" }, end: { dateTime: jst(p.end), timeZone: "Asia/Tokyo" },
});

export type Google = (method: string, path: string, json?: unknown) => Promise<{ status: number; data: Record<string, any> }>; // eslint-disable-line @typescript-eslint/no-explicit-any
export const google = (access: string): Google => async (method, path, json) => {
  const r = await fetch(API + path, {
    method, headers: { authorization: `Bearer ${access}`, ...(json ? { "content-type": "application/json" } : {}) },
    body: json ? JSON.stringify(json) : undefined,
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
};

/** Make the calendar's events match `want` exactly: insert missing, update changed, delete the rest. */
export async function applyEvents(g: Google, calId: string, want: Pickup[]): Promise<"ok" | "gone"> {
  const base = `/calendars/${encodeURIComponent(calId)}/events`;
  const have = new Map<string, Record<string, any>>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  for (let page = ""; ;) {
    const r = await g("GET", `${base}?maxResults=2500&showDeleted=false${page ? `&pageToken=${page}` : ""}`);
    if (r.status === 404) return "gone";
    if (r.status !== 200) throw new Error(`events.list ${r.status}`);
    for (const e of r.data.items || []) have.set(e.id, e);
    if (!(page = r.data.nextPageToken || "")) break;
  }
  for (const p of want) {
    const id = eventId(p.id), b = body(p), e = have.get(id);
    have.delete(id);
    if (e && e.summary === b.summary && (e.description || "") === b.description && (e.location || "") === (b.location || "")
      && Date.parse(e.start?.dateTime) === p.start && Date.parse(e.end?.dateTime) === p.end) continue;
    // A deleted event keeps its id (insert → 409): PUT revives it.
    const r = e ? { status: 409 } : await g("POST", base, { id, ...b });
    if (r.status === 409) await g("PUT", `${base}/${id}`, { id, ...b });
    else if (r.status >= 300) throw new Error(`events.insert ${r.status}`);
  }
  for (const id of have.keys()) if (id.startsWith("sayo")) await g("DELETE", `${base}/${id}`);
  return "ok";
}

async function oauth(params: Record<string, string>) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GCAL_CLIENT_ID!, client_secret: process.env.GCAL_CLIENT_SECRET!, ...params }),
  });
  return { ok: r.ok, data: (await r.json().catch(() => ({}))) as Record<string, string> };
}
export const exchange = (code: string, redirect: string) => oauth({ grant_type: "authorization_code", code, redirect_uri: redirect });
export const refreshed = async (rt: string) => (await oauth({ grant_type: "refresh_token", refresh_token: rt })).data.access_token || "";
export const revoke = (token: string) => fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: "POST" }).catch(() => null);

export async function createCalendar(g: Google) {
  const r = await g("POST", "/calendars", { summary: CAL_NAME, timeZone: "Asia/Tokyo" });
  if (r.status !== 200 || !r.data.id) throw new Error(`calendars.insert ${r.status}`);
  return String(r.data.id);
}

export const syncRef = (db: Firestore, shop: string) => doc(db, "calSync", shop);

/** Reconcile one shop's booked pickups into its connected Google calendar. Idempotent. */
export async function reconcile(shop: string): Promise<"off" | "none" | "lost" | "ok"> {
  if (!gcalOn()) return "off";
  const db = await serverDb();
  const d = (await getDoc(syncRef(db, shop))).data();
  if (!d?.enc) return "none";
  const t = await oauth({ grant_type: "refresh_token", refresh_token: await unseal(String(d.enc)) });
  if (!t.ok) {
    if (t.data.error === "invalid_grant") { await setDoc(syncRef(db, shop), { at: Date.now() }); return "lost"; }
    throw new Error(`token ${t.data.error}`);
  }
  const g = google(t.data.access_token);
  const want = pickups(await shopStore(db, shop));
  let cal = String(d.calendarId || "");
  if (!cal || (await applyEvents(g, cal, want)) === "gone") {
    cal = await createCalendar(g); // the seller deleted it: start a fresh one
    await setDoc(syncRef(db, shop), { calendarId: cal, enc: d.enc, at: Date.now() });
    await applyEvents(g, cal, want);
  }
  return "ok";
}

export async function connectedShops(): Promise<string[]> {
  const db = await serverDb();
  return (await getDocs(collection(db, "calSync"))).docs.filter((x) => x.data().enc).map((x) => x.id);
}
