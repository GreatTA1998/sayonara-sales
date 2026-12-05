/** Client fire-and-forget OA push (server no-ops without token). */
export type NotifyKind = "confirm" | "decline" | "reschedule" | "waitlist" | "wait_open" | "comment_reply";

export function notifyLine(
  to: string,
  kind: NotifyKind,
  p: { day?: string; slot?: string; code?: string; reason?: string; items?: string[]; url?: string } = {},
) {
  const uid = (to || "").trim();
  if (!uid || typeof window === "undefined") return;
  void fetch("/api/line/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to: uid, kind, ...p }),
  }).catch(() => { /* soft */ });
}

/** New pickup request → owner OA push. Server looks up ownerLineUid; no-ops if none. */
export function notifyOwnerRequest(shop: string, p: {
  buyer: string; items: string[]; day: string; slot: string; note?: string;
}) {
  if (typeof window === "undefined" || !shop) return;
  void fetch("/api/line/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "request", shop, ...p }),
  }).catch(() => { /* request already succeeded */ });
}

/** Buyer comment → owner OA push. Server loads the comment and ownerLineUid; client cannot pick the dest. */
export function notifyOwnerComment(shop: string, p: { itemId: string; commentId: string }) {
  const item = (p.itemId || "").trim();
  const comment = (p.commentId || "").trim();
  if (typeof window === "undefined" || !shop || !item || !comment) return;
  void fetch("/api/line/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "comment", shop, item, comment }),
  }).catch(() => { /* comment already saved */ });
}
