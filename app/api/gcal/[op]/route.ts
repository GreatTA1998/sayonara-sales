import { doc, getDoc, setDoc } from "firebase/firestore";
import { connectedShops, createCalendar, exchange, GCAL_SCOPE, gcalOn, google, reconcile, refreshed, revoke, seal, syncRef, unseal } from "@/lib/gcal";
import { serverDb } from "@/lib/fb-server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ op: string }> };
const json = (o: unknown, status = 200) => Response.json(o, { status });
const back = (req: Request, to: string, clear = false) =>
  new Response(null, { status: 302, headers: { location: new URL(to, req.url).toString(), ...(clear ? { "set-cookie": "gcal=; Path=/api/gcal; Max-Age=0" } : {}) } });

/** The calendar-feed token (secret, minted only by the shop's admin) proves who may connect. */
async function shopOf(token: string) {
  if (!/^[0-9a-f]{32}$/.test(token)) return "";
  const f = await getDoc(doc(await serverDb(), "calFeeds", token));
  return f.exists() ? String(f.data().shopId) : "";
}

export async function GET(req: Request, { params }: Ctx) {
  const op = (await params).op, url = new URL(req.url);
  if (op === "status") return json({ on: gcalOn() });
  if (!gcalOn()) return json({ error: "off" }, 404);
  const redirect = `${url.origin}/api/gcal/callback`;
  try {
    if (op === "connect") {
      const t = url.searchParams.get("t") || "";
      if (!(await shopOf(t))) return json({ error: "not found" }, 404);
      const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
      const q = new URLSearchParams({
        client_id: process.env.GCAL_CLIENT_ID!, redirect_uri: redirect, response_type: "code", scope: GCAL_SCOPE,
        access_type: "offline", prompt: "consent", state: nonce,
      });
      return new Response(null, { status: 302, headers: {
        location: `https://accounts.google.com/o/oauth2/v2/auth?${q}`,
        "set-cookie": `gcal=${nonce}.${t}; Path=/api/gcal; Max-Age=600; HttpOnly; Secure; SameSite=Lax`,
      } });
    }
    if (op === "callback") {
      const [nonce, t] = (/(?:^|; )gcal=([^;]+)/.exec(req.headers.get("cookie") || "")?.[1] || "").split(".");
      const shop = nonce && nonce === url.searchParams.get("state") ? await shopOf(t) : "";
      if (!shop) return back(req, "/", true);
      const code = url.searchParams.get("code");
      const tok = code ? await exchange(code, redirect) : null;
      if (!tok?.ok || !tok.data.refresh_token) return back(req, `/s/${shop}/admin?gcal=err`, true);
      const db = await serverDb();
      const g = google(tok.data.access_token);
      const old = (await getDoc(syncRef(db, shop))).data()?.calendarId;
      const cal = old && (await g("GET", `/calendars/${encodeURIComponent(old)}`)).status === 200 ? String(old) : await createCalendar(g);
      await setDoc(syncRef(db, shop), { calendarId: cal, enc: await seal(tok.data.refresh_token), at: Date.now() });
      await reconcile(shop);
      return back(req, `/s/${shop}/admin?gcal=1`, true);
    }
    if (op === "cron") {
      const auth = req.headers.get("authorization");
      if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) return json({ error: "unauthorized" }, 401);
      const shops = await connectedShops(), fail: string[] = [];
      for (const s of shops) await reconcile(s).catch(() => fail.push(s));
      return json({ shops: shops.length, failed: fail.length });
    }
  } catch { return json({ error: "unavailable" }, 503); }
  return json({ error: "not found" }, 404);
}

export async function POST(req: Request, { params }: Ctx) {
  const op = (await params).op;
  if (!gcalOn()) return json({ error: "off" }, 404);
  const b = (await req.json().catch(() => ({}))) as { shop?: string; t?: string };
  try {
    if (op === "sync") {
      if (!/^[a-z0-9-]{1,40}$/.test(String(b.shop))) return json({ error: "bad shop" }, 400);
      return json({ state: await reconcile(String(b.shop)) });
    }
    if (op === "disconnect") {
      const shop = await shopOf(String(b.t));
      if (!shop) return json({ error: "not found" }, 404);
      const db = await serverDb(), ref = syncRef(db, shop), d = (await getDoc(ref)).data();
      if (d?.enc) {
        const rt = await unseal(String(d.enc));
        const t = await refreshed(rt);
        if (t && d.calendarId) await google(t)("DELETE", `/calendars/${encodeURIComponent(String(d.calendarId))}`);
        await revoke(rt);
      }
      await setDoc(ref, { at: Date.now() });
      return json({ ok: true });
    }
  } catch { return json({ error: "unavailable" }, 503); }
  return json({ error: "not found" }, 404);
}
