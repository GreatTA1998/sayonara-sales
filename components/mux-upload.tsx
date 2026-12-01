"use client";
import { useSyncExternalStore } from "react";
import { Snack } from "@/components/snack";
import { adminAct } from "@/lib/live";
/** 内見動画 upload outside the admin page: in-app navigation keeps the PUT + poll alive (a reload doesn't). ≤30s is enforced server-side. */
let up = { shop: "", msg: "", err: false };
const subs = new Set<() => void>(), set = (shop = "", msg = "", err = false) => { up = { shop, msg, err }; subs.forEach((f) => f()); };
export const useMuxUpload = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => up, () => up);
const json = async (r: Response) => ({ ok: r.ok, ...(await r.json()) as { uploadUrl?: string; uploadId?: string; status?: string; playbackId?: string; error?: string } });

export async function uploadMux(shop: string, file: File) {
  if (up.msg && !up.err) return;
  set(shop, "内見動画をアップロード中…");
  try {
    if ((file.type && !file.type.startsWith("video/")) || file.size > 80 * 1024 * 1024) throw new Error("80MBまでの動画を選んでください");
    const q = `/api/admin/video?shop=${encodeURIComponent(shop)}`;
    const c = await json(await fetch(q, { method: "POST", credentials: "same-origin" }));
    if (!c.ok) throw new Error(c.error || "失敗しました");
    if (!(await fetch(String(c.uploadUrl), { method: "PUT", body: file, headers: { "content-type": file.type || "video/mp4" } })).ok) throw new Error("アップロードに失敗しました");
    set(shop, "内見動画を処理中…");
    let id = "";
    for (let i = 0; i < 90 && !id; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const b = await json(await fetch(`${q}&upload=${encodeURIComponent(String(c.uploadId))}`, { credentials: "same-origin" }));
      if (b.status === "error" || !b.ok) throw new Error(b.error || "処理に失敗しました");
      if (b.status === "ready") id = b.playbackId || "";
    }
    if (!id) throw new Error("処理がタイムアウトしました");
    await adminAct(shop, { action: "profile", muxPlaybackId: id }); // video field only: never clobber bio edited meanwhile
    set();
  } catch (e) {
    set(shop, e instanceof Error ? e.message : "失敗しました", true);
    setTimeout(() => { if (up.err) set(); }, 6000);
  }
}
/** In AppNav, so the indicator follows the owner to any page. */
export function MuxUploadSnack() { const s = useMuxUpload(); return s.msg ? <Snack snack={{ msg: s.msg, kind: s.err ? "err" : "busy" }} /> : null; }
