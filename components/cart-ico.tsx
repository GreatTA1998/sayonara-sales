"use client";
import { useSyncExternalStore } from "react";

export type CartIconVariant = "a" | "b" | "c" | "d";

const FONT = "ui-sans-serif,system-ui,-apple-system,sans-serif";

function Figure({ x, y, n, size, fill = "currentColor" }: { x: number; y: number; n: number; size: number; fill?: string }) {
  const wide = n > 9;
  return (
    <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fill={fill}
      fontSize={n > 99 ? size * 0.62 : wide ? size * 0.76 : size} fontWeight={700}
      fontFamily={FONT} letterSpacing={wide ? -0.06 : 0}
      style={{ fontVariantNumeric: "tabular-nums" }}>{n > 99 ? "99" : n}</text>
  );
}

const SW = 2;
const ST = { fill: "none", stroke: "currentColor", strokeWidth: SW, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

/** Four cart shapes with the count fitted in the basket. a = original site path; b = Amazon-style open mouth; c = Lucide; d = Material-style. */
export function CartCountIcon({ n, variant }: { n: number; variant: CartIconVariant }) {
  return (
    <svg className="cart-ico" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" overflow="visible">
      {variant === "a" && (
        <>
          {/* Exact pre-#462 path, wheels, and stroke. */}
          <circle cx="9" cy="20" r="1.6" fill="currentColor" />
          <circle cx="18" cy="20" r="1.6" fill="currentColor" />
          <path {...ST} d="M3 4h2l2 12h11l2-8H7" />
          <Figure x={13.2} y={12.15} n={n} size={7.3} />
        </>
      )}
      {variant === "b" && (
        <>
          {/* Bold side-view cart, open mouth; number sits in the basket opening. */}
          <path {...ST} d="M6 8.2V3.6H2.8" />
          <path {...ST} d="M6 8.2 7.6 17.2h8.8L18 8.2" />
          <circle cx="9.4" cy="20.15" r="1.55" fill="currentColor" />
          <circle cx="16.2" cy="20.15" r="1.55" fill="currentColor" />
          <Figure x={12.2} y={10.5} n={n} size={8.2} />
        </>
      )}
      {variant === "c" && (
        <>
          {/* Lucide shopping-cart (ISC), number in the bucket. */}
          <path {...ST} d="m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18" />
          <path {...ST} d="M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25" />
          <circle cx="8" cy="20" r="2" {...ST} />
          <circle cx="18" cy="20" r="2" {...ST} />
          <Figure x={12.6} y={9.5} n={n} size={7.6} />
        </>
      )}
      {variant === "d" && (
        <>
          {/* Material Symbols-style shopping_cart: left hook, flared basket, rear rail. */}
          <path {...ST} d="M2.2 5.2V3.3h3.2" />
          <path {...ST} d="M5.4 5.2h13.4l-2.7 7.1H8.2Z" />
          <path {...ST} d="M7 14.7h11.3" />
          <circle cx="7.3" cy="20" r="1.65" fill="currentColor" />
          <circle cx="16.7" cy="20" r="1.65" fill="currentColor" />
          <Figure x={12.3} y={8.6} n={n} size={7.2} />
        </>
      )}
    </svg>
  );
}

const ALIAS: Record<string, CartIconVariant> = {
  a: "a", original: "a",
  b: "b", amazon: "b",
  c: "c", lucide: "c",
  d: "d", material: "d",
};

type CartPreview = { variant: CartIconVariant; count?: number };
function preview(): CartPreview {
  if (typeof window === "undefined") return { variant: "a" };
  const q = new URLSearchParams(window.location.search);
  const variant = ALIAS[q.get("cart") || ""] || "a";
  const raw = q.get("cartn");
  const count = raw != null && /^\d+$/.test(raw) ? Math.min(99, Number(raw)) : undefined;
  return { variant, count };
}

/** Preview-only: `?cart=a|b|c|d` (or original|amazon|lucide|material) and optional `?cartn=12`. Defaults to A. */
export function useCartPreview() {
  return useSyncExternalStore(
    (cb) => { window.addEventListener("popstate", cb); return () => window.removeEventListener("popstate", cb); },
    preview,
    (): CartPreview => ({ variant: "a" }),
  );
}
