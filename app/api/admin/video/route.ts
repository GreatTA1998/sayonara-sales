import { NextResponse } from "next/server";
import { parseShop } from "@/lib/store";

export const dynamic = "force-dynamic";

type Mux = Record<string, any>;
const MAX = 30, HOLD = 15 * 60 * 1000;
const inflight = new Map<string, { id: string; t: number }>();
const json = (data: object, status = 200) => NextResponse.json(data, { status });
const dead = (s: unknown) => s === "timed_out" || s === "errored" || s === "cancelled";
function originOk(req: Request) {
  const host = new URL(req.url).origin;
  const origin = (req.headers.get("origin") || "").replace(/\/$/, "");
  if (origin === host || req.headers.get("sec-fetch-site") === "same-origin") return origin || host;
  if (process.env.NODE_ENV !== "production" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
  return "";
}
function muxAuth() {
  const id = process.env.MUX_TOKEN_ID || "", secret = process.env.MUX_TOKEN_SECRET || "";
  return id && secret ? `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}` : "";
}
async function mux(path: string, init?: RequestInit): Promise<Mux> {
  const authorization = muxAuth();
  if (!authorization) throw new Error("MUX_UNCONFIGURED");
  const res = await fetch(`https://api.mux.com/video/v1${path}`, { ...init, headers: { authorization, "content-type": "application/json", ...init?.headers } });
  const body = await res.json().catch(() => ({})) as { data?: Mux; error?: { messages?: string[] } };
  if (!res.ok) throw new Error(body.error?.messages?.[0] || `Mux ${res.status}`);
  return body.data || {};
}
function gate(req: Request) {
  if (!originOk(req)) return json({ error: "Forbidden" }, 403);
  if (!muxAuth()) return json({ error: "Mux が設定されていません" }, 500);
  try { return parseShop((new URL(req.url).searchParams.get("shop") || "").trim() || "_"); }
  catch { return json({ error: "Bad shop" }, 400); }
}
function muxErr(e: unknown) {
  const m = e instanceof Error ? e.message : "失敗しました";
  return json({ error: m === "MUX_UNCONFIGURED" ? "Mux が設定されていません" : m }, 500);
}
const drop = (shop: string, id?: string) => { const cur = inflight.get(shop); if (cur && (!id || cur.id === id)) inflight.delete(shop); };
async function blocked(shop: string) {
  const cur = inflight.get(shop);
  if (!cur) return false;
  if (Date.now() - cur.t > HOLD) { inflight.delete(shop); return false; }
  try { return dead((await mux(`/uploads/${cur.id}`)).status) ? (inflight.delete(shop), false) : true; }
  catch { inflight.delete(shop); return false; }
}
export async function POST(req: Request) {
  const shop = gate(req);
  if (shop instanceof NextResponse) return shop;
  try {
    if (await blocked(shop)) return json({ error: "すでに処理中です" }, 409);
    const data = await mux("/uploads", { method: "POST", body: JSON.stringify({
      cors_origin: originOk(req), timeout: 900,
      new_asset_settings: { playback_policies: ["public"], static_renditions: [{ resolution: "highest" }], passthrough: shop },
    }) });
    inflight.set(shop, { id: String(data.id), t: Date.now() });
    return json({ uploadUrl: data.url, uploadId: data.id });
  } catch (e) { return muxErr(e); }
}
export async function GET(req: Request) {
  const shop = gate(req);
  if (shop instanceof NextResponse) return shop;
  const id = new URL(req.url).searchParams.get("upload") || "";
  if (!id) return json({ error: "upload required" }, 400);
  const fail = (error: string) => { drop(shop, id); return json({ status: "error", error }); };
  try {
    const u = await mux(`/uploads/${id}`);
    if (u.new_asset_settings?.passthrough && u.new_asset_settings.passthrough !== shop) return json({ error: "Forbidden" }, 403);
    if (dead(u.status)) return fail("処理に失敗しました");
    if (!u.asset_id) return json({ status: "waiting" });
    const a = await mux(`/assets/${u.asset_id}`);
    if (a.passthrough && a.passthrough !== shop) return json({ error: "Forbidden" }, 403);
    if (a.status === "errored") return fail("処理に失敗しました");
    if (a.status !== "ready") return json({ status: "waiting" });
    if (Number(a.duration || 0) > MAX) {
      await mux(`/assets/${u.asset_id}`, { method: "DELETE" }).catch(() => {}); return fail("30秒以内にしてください");
    }
    const mp4 = (a.static_renditions?.files || []).find((f: Mux) => f.resolution === "highest" || f.name === "highest.mp4");
    if (mp4?.status === "errored" || mp4?.status === "skipped") return fail("処理に失敗しました");
    const pb = (a.playback_ids || []).find((p: Mux) => p.policy === "public") || a.playback_ids?.[0];
    if (mp4?.status !== "ready" || !pb?.id) return json({ status: "waiting" });
    drop(shop, id);
    return json({ status: "ready", playbackId: pb.id });
  } catch (e) { return muxErr(e); }
}
