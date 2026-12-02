const FONT = "ui-sans-serif,system-ui,-apple-system,sans-serif";

/** Amazon-style open-mouth cart on a 28×24 grid. Tapered basket, 2px strokes, wheels under the bottom corners. */
export function CartCountIcon({ n }: { n: number }) {
  const wide = n > 9;
  return (
    <svg className="cart-ico" width="28" height="24" viewBox="0 0 28 24" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="butt" strokeLinejoin="miter"
        d="M2 3H6V7L9 17H23L26 7" />
      <circle cx="9" cy="21" r="2" fill="currentColor" />
      <circle cx="23" cy="21" r="2" fill="currentColor" />
      <text x={n === 1 ? 16.6 : 16} y="11.5" textAnchor="middle" dominantBaseline="central" fill="currentColor"
        fontSize={n > 99 ? 8 : wide ? 10 : 11} fontWeight={700} fontFamily={FONT}
        letterSpacing={wide ? -0.06 : 0} style={{ fontVariantNumeric: "tabular-nums" }}>{n > 99 ? "99" : n}</text>
    </svg>
  );
}
