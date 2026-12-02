const FONT = "ui-sans-serif,system-ui,-apple-system,sans-serif";

/** Amazon-style open-mouth cart on a 28×24 grid. Stroke 2, integer coords; wheels under the bottom corners. */
export function CartCountIcon({ n }: { n: number }) {
  const wide = n > 9;
  return (
    <svg className="cart-ico" width="28" height="24" viewBox="0 0 28 24" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter"
        d="M2 3h4v14h18V7" />
      <circle cx="6" cy="21" r="2" fill="currentColor" />
      <circle cx="24" cy="21" r="2" fill="currentColor" />
      <text x={n === 1 ? 15.5 : 15} y="12" textAnchor="middle" dominantBaseline="central" fill="currentColor"
        fontSize={n > 99 ? 8 : wide ? 10 : 11} fontWeight={700} fontFamily={FONT}
        letterSpacing={wide ? -0.06 : 0} style={{ fontVariantNumeric: "tabular-nums" }}>{n > 99 ? "99" : n}</text>
    </svg>
  );
}
