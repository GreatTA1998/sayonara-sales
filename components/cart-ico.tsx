"use client";
import { useSyncExternalStore } from "react";

export type CartIconVariant = "a" | "b" | "c";

const FONT = "ui-sans-serif,system-ui,-apple-system,sans-serif";
/** Basket drawn as a type well: wide, flat-sided, room for a tabular 12. */
const BASKET = "M6.25 8.1h14.7a1.2 1.2 0 0 1 1.2 1.2v6.25a1.2 1.2 0 0 1-1.2 1.2H6.25a1.2 1.2 0 0 1-1.2-1.2V9.3a1.2 1.2 0 0 1 1.2-1.2z";
const HANDLE = "M3.1 5.2h2.4l1.05 2.9";

function Figure({ x, y, n, size, fill }: { x: number; y: number; n: number; size: number; fill: string }) {
  const wide = n > 9;
  return (
    <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fill={fill}
      fontSize={n > 99 ? size * 0.62 : wide ? size * 0.76 : size} fontWeight={700}
      fontFamily={FONT} letterSpacing={wide ? -0.05 : 0}
      style={{ fontVariantNumeric: "tabular-nums" }}>{n > 99 ? "99" : n}</text>
  );
}

/** Custom cart/bag with the count drawn in the body. a = stroke numeral; b = white fill + brand numeral when non-empty; c = tote type-well. */
export function CartCountIcon({ n, variant }: { n: number; variant: CartIconVariant }) {
  if (variant === "c") {
    return (
      <svg className="cart-ico" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7.4 8.15c0-3.7 9.2-3.7 9.2 0" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <path d="M5 8.15v10a2.1 2.1 0 0 0 2.1 2.1h9.8a2.1 2.1 0 0 0 2.1-2.1v-10" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        <Figure x={12} y={15.9} n={n} size={10.3} fill="currentColor" />
      </svg>
    );
  }
  const filled = variant === "b" && n > 0;
  return (
    <svg className={`cart-ico${variant === "b" ? " cart-b" : ""}`} width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
      <path d={HANDLE} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <path d={BASKET} fill={filled ? "#fff" : "none"} stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
      <circle cx="9.15" cy="20" r="1.3" fill="currentColor" />
      <circle cx="18.2" cy="20" r="1.3" fill="currentColor" />
      <Figure x={13.6} y={12.55} n={n} size={10.2} fill={filled ? "#ff9900" : "currentColor"} />
    </svg>
  );
}

type CartPreview = { variant: CartIconVariant; count?: number };
function preview(): CartPreview {
  if (typeof window === "undefined") return { variant: "a" };
  const q = new URLSearchParams(window.location.search);
  const v = q.get("cart");
  const variant: CartIconVariant = v === "b" || v === "c" ? v : "a";
  const raw = q.get("cartn");
  const count = raw != null && /^\d+$/.test(raw) ? Math.min(99, Number(raw)) : undefined;
  return { variant, count };
}

/** Preview-only: `?cart=a|b|c` and optional `?cartn=12`. Defaults to A. */
export function useCartPreview() {
  return useSyncExternalStore(
    (cb) => { window.addEventListener("popstate", cb); return () => window.removeEventListener("popstate", cb); },
    preview,
    (): CartPreview => ({ variant: "a" }),
  );
}
