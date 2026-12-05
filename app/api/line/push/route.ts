import { NextResponse } from "next/server";
import { dayLbl } from "@/lib/days";
import { SITE_URL } from "@/lib/site";
import {
  itemPagePath, linePushLogKey, linePushText, lineUidOk, loadShopComment, pushLine, requestOrigin, safeDocId, safeShop, shopOwnerLineUid,
  type LinePushKind,
} from "@/lib/line";

export const dynamic = "force-dynamic";

const KINDS = new Set<LinePushKind>(["confirm", "decline", "reschedule", "waitlist", "wait_open", "request", "comment_reply", "comment"]);

function textParams(body: Record<string, unknown>) {
  const dayRaw = String(body.day || "").trim();
  return {
    day: dayRaw ? dayLbl(dayRaw) : "",
    slot: String(body.slot || "").trim(),
    code: String(body.code || "").trim().slice(0, 16),
    reason: String(body.reason || "").trim().slice(0, 400),
    buyer: String(body.buyer || body.contact || "").trim().slice(0, 40),
    items: Array.isArray(body.items) ? body.items.map((x) => String(x).trim()).filter(Boolean).slice(0, 12) : [],
    note: String(body.note || "").trim().slice(0, 200),
  };
}

/** OA push — templates only; no-ops when LINE_CHANNEL_ACCESS_TOKEN unset.
 *  kind=request|comment: server looks up the shop's ownerLineUid (client cannot pick the dest).
 *  kind=comment also verifies the comment exists and is not the owner's own. */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "bad json" }, { status: 400 }); }
  const kind = String(body.kind || "").trim() as LinePushKind;
  if (!KINDS.has(kind)) {
    return NextResponse.json({ ok: false, error: "bad to/kind" }, { status: 400 });
  }
  const params = textParams(body);

  const publicBase = (req: Request) => {
    const origin = requestOrigin(req);
    const host = (() => { try { return new URL(origin).host; } catch { return ""; } })();
    return host && !host.endsWith("vercel.app") ? origin : SITE_URL;
  };

  if (kind === "request") {
    const shop = safeShop(String(body.shop || ""));
    if (!shop) return NextResponse.json({ ok: false, error: "bad shop" }, { status: 400 });
    const to = await shopOwnerLineUid(shop);
    if (!to) return NextResponse.json({ ok: true, skipped: true });
    const url = `${publicBase(req)}/s/${shop}/admin`;
    const result = await pushLine(to, linePushText("request", { ...params, url }));
    return NextResponse.json(result);
  }

  if (kind === "comment") {
    const shop = safeShop(String(body.shop || ""));
    const itemId = safeDocId(String(body.item || ""));
    const commentId = safeDocId(String(body.comment || ""));
    if (!shop || !itemId || !commentId) {
      return NextResponse.json({ ok: false, error: "bad comment" }, { status: 400 });
    }
    const row = await loadShopComment(shop, itemId, commentId);
    if (!row) return NextResponse.json({ ok: false, error: "no comment" }, { status: 404 });
    // Owner's own comment (seller tag or same Firebase uid) — never notify.
    if (row.seller || (row.ownerUid && row.authorUid && row.authorUid === row.ownerUid)) {
      return NextResponse.json({ ok: true, skipped: true });
    }
    const to = await shopOwnerLineUid(shop);
    if (!to) return NextResponse.json({ ok: true, skipped: true });
    const key = linePushLogKey("comment", shop, itemId, commentId);
    const { claimPushOnce } = await import("@/lib/line-push-log");
    if (!(await claimPushOnce(key))) return NextResponse.json({ ok: true, skipped: true, duplicate: true });
    const path = itemPagePath(shop, itemId);
    const url = path ? `${publicBase(req)}${path}` : "";
    const result = await pushLine(to, linePushText("comment", {
      buyer: row.name, reason: row.text, items: row.itemName ? [row.itemName] : [], url,
    }));
    return NextResponse.json(result);
  }

  const to = String(body.to || "").trim();
  if (!lineUidOk(to)) {
    return NextResponse.json({ ok: false, error: "bad to/kind" }, { status: 400 });
  }
  const result = await pushLine(to, linePushText(kind, params));
  return NextResponse.json(result);
}
