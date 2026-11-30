import { NextResponse } from "next/server";
import { dayLbl } from "@/lib/days";
import { SITE_URL } from "@/lib/site";
import {
  linePushText, lineUidOk, pushLine, requestOrigin, safeShop, shopOwnerLineUid,
  type LinePushKind,
} from "@/lib/line";

export const dynamic = "force-dynamic";

const KINDS = new Set<LinePushKind>(["confirm", "decline", "reschedule", "waitlist", "wait_open", "request", "comment_reply"]);

function textParams(body: Record<string, unknown>) {
  const dayRaw = String(body.day || "").trim();
  return {
    day: dayRaw ? dayLbl(dayRaw) : "",
    slot: String(body.slot || "").trim(),
    code: String(body.code || "").trim().slice(0, 16),
    reason: String(body.reason || "").trim().slice(0, 400),
    buyer: String(body.buyer || body.contact || "").trim().slice(0, 40),
    items: Array.isArray(body.items) ? body.items.map((x) => String(x).trim()).filter(Boolean).slice(0, 12) : [],
  };
}

/** OA push — templates only; no-ops when LINE_CHANNEL_ACCESS_TOKEN unset.
 *  kind=request: server looks up the shop's ownerLineUid (client cannot pick the dest). */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "bad json" }, { status: 400 }); }
  const kind = String(body.kind || "").trim() as LinePushKind;
  if (!KINDS.has(kind)) {
    return NextResponse.json({ ok: false, error: "bad to/kind" }, { status: 400 });
  }
  const params = textParams(body);

  if (kind === "request") {
    const shop = safeShop(String(body.shop || ""));
    if (!shop) return NextResponse.json({ ok: false, error: "bad shop" }, { status: 400 });
    const to = await shopOwnerLineUid(shop);
    if (!to) return NextResponse.json({ ok: true, skipped: true });
    const origin = requestOrigin(req);
    const host = (() => { try { return new URL(origin).host; } catch { return ""; } })();
    const base = host && !host.endsWith("vercel.app") ? origin : SITE_URL;
    const url = `${base}/s/${shop}/admin`;
    const result = await pushLine(to, linePushText("request", { ...params, url }));
    return NextResponse.json(result);
  }

  const to = String(body.to || "").trim();
  if (!lineUidOk(to)) {
    return NextResponse.json({ ok: false, error: "bad to/kind" }, { status: 400 });
  }
  const result = await pushLine(to, linePushText(kind, params));
  return NextResponse.json(result);
}
