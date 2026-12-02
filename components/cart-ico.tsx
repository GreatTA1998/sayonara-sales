const FONT = "ui-sans-serif,system-ui,-apple-system,sans-serif";

/** Amazon-style open-mouth cart; the count sits in the basket opening (0 stays visible). */
export function CartCountIcon({ n }: { n: number }) {
  const wide = n > 9;
  return (
    <svg className="cart-ico" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" overflow="visible">
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M6 8.2V3.6H2.8" />
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M6 8.2 7.6 17.2h8.8L18 8.2" />
      <circle cx="9.4" cy="20.15" r="1.55" fill="currentColor" />
      <circle cx="16.2" cy="20.15" r="1.55" fill="currentColor" />
      <text x="12.2" y="10.5" textAnchor="middle" dominantBaseline="central" fill="currentColor"
        fontSize={n > 99 ? 5.1 : wide ? 6.2 : 8.2} fontWeight={700} fontFamily={FONT}
        letterSpacing={wide ? -0.06 : 0} style={{ fontVariantNumeric: "tabular-nums" }}>{n > 99 ? "99" : n}</text>
    </svg>
  );
}
