"use client";
import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent as PtrEv } from "react";

export type SnackKind = "ok" | "err" | "busy";
export type SnackAction = { label: string; onClick: () => void };
export type SnackState = { msg: string; kind: SnackKind; action?: SnackAction } | null;

/** Swallow the click that follows a pointerup mask dismiss (avoids click-through). */
function swallowGhostClick() {
  const stop = (ev: Event) => { ev.preventDefault(); ev.stopPropagation(); };
  document.addEventListener("click", stop, true);
  document.addEventListener("pointerup", stop, true);
  window.setTimeout(() => {
    document.removeEventListener("click", stop, true);
    document.removeEventListener("pointerup", stop, true);
  }, 400);
}

/** Refcounted body scroll lock (iOS Safari + desktop). */
let lockN = 0, lockY = 0, lockPrev = "";
function bodyLock() {
  if (typeof document === "undefined") return;
  if (lockN++ === 0) {
    lockY = window.scrollY;
    lockPrev = document.body.style.cssText;
    document.body.style.cssText =
      `${lockPrev};position:fixed;top:-${lockY}px;left:0;right:0;width:100%;overflow:hidden`;
  }
}
function bodyUnlock() {
  if (typeof document === "undefined" || --lockN > 0) return;
  lockN = 0;
  document.body.style.cssText = lockPrev;
  window.scrollTo(0, lockY);
}
/** Lock background scroll while an overlay (sheet/mask/cam) is open. */
export function useBodyScrollLock(on: boolean) {
  useEffect(() => { if (!on) return; bodyLock(); return bodyUnlock; }, [on]);
}

/** Lift a bottom sheet by the iOS keyboard overlap so search results stay tappable. */
export function useSheetVisualViewport(on: boolean, sel = ".sheet.drawer") {
  useEffect(() => {
    if (!on || typeof window === "undefined") return;
    const sheet = document.querySelector(sel) as HTMLElement | null;
    const vv = window.visualViewport;
    if (!sheet || !vv) return;
    const apply = () => {
      const overlap = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      sheet.style.bottom = overlap ? `${overlap}px` : "";
      // 100svh does not shrink with the iOS keyboard; cap so results stay on screen.
      const gap = Math.min(48, Math.max(8, vv.height * 0.1));
      sheet.style.maxHeight = `${Math.max(160, vv.height - gap)}px`;
    };
    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    return () => {
      vv.removeEventListener("resize", apply);
      vv.removeEventListener("scroll", apply);
      sheet.style.bottom = "";
      sheet.style.maxHeight = "";
    };
  }, [on, sel]);
}

/** Backdrop dismiss: pointerdown+up both on mask only (prefs). */
export function useMaskDismiss(onClose: () => void, blocked = false) {
  const ptr = useRef(false);
  return {
    onPointerDownCapture: (e: PtrEv<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) { ptr.current = false; return; }
      e.stopPropagation();
      ptr.current = true;
    },
    onPointerUpCapture: (e: PtrEv<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return;
      e.stopPropagation();
      if (!ptr.current || blocked) return;
      if (typeof window !== "undefined" && window.getSelection()?.toString()) return;
      swallowGhostClick();
      onClose();
    },
    onClickCapture: (e: MouseEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return;
      e.stopPropagation();
      e.preventDefault();
    },
  };
}

export function useSnack() {
  const [snack, setSnack] = useState<SnackState>(null);
  const show = useCallback((msg: string, kind: SnackKind = "ok", action?: SnackAction) => {
    setSnack({ msg, kind, action });
  }, []);
  useEffect(() => {
    if (!snack || snack.kind === "busy") return;
    const t = setTimeout(() => setSnack(null), snack.action ? 4500 : snack.msg.includes("\n") ? 5500 : 2200);
    return () => clearTimeout(t);
  }, [snack]);
  return { snack, show };
}

export function Snack({ snack }: { snack: SnackState }) {
  if (!snack) return null;
  const i = snack.msg.indexOf("\n");
  const title = i < 0 ? snack.msg : snack.msg.slice(0, i);
  const sub = i < 0 ? "" : snack.msg.slice(i + 1);
  return (
    <div role="status" className="snack text-base" data-k={snack.kind}>
      <span className="snack-body">{title}{sub ? <span className="snack-sub">{sub}</span> : null}</span>
      {snack.action && <button type="button" className="snack-act" onClick={snack.action.onClick}>{snack.action.label}</button>}
    </div>
  );
}
