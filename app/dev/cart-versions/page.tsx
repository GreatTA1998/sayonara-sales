"use client";
import { CartCountIcon, type CartIconVariant } from "@/components/cart-ico";

const BELL = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 8A6 6 0 1 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
  </svg>
);

function Bar({ n, variant }: { n: number; variant: CartIconVariant }) {
  return (
    <header className="bar" data-shot={`${variant}-${n}`}>
      <span className="area">目黒区</span>
      <span className="span">退去まで6日</span>
      <span className="bar-end">
        <span className="bell"><button type="button" className="bell-btn" tabIndex={-1}>{BELL}</button></span>
        <button type="button" className="req cart">
          <CartCountIcon n={n} variant={variant} />引取依頼
        </button>
      </span>
    </header>
  );
}

const VERSIONS: { id: CartIconVariant; name: string; note: string }[] = [
  { id: "a", name: "A — Original site cart", note: "The exact cart path used on the shop before this preview, including the filled wheels. The count sits in the basket, including 0. No badge." },
  { id: "b", name: "B — Amazon-style open mouth", note: "A simple, bold side-view cart with an open basket. The count sits in the mouth of the basket (Amazon’s placement). Recreated in SVG for our orange pill — dark icon and dark numeral so the number stays visible. ?cart=amazon also works." },
  { id: "c", name: "C — Lucide shopping-cart", note: "The current Lucide shopping-cart (refined chassis, ring wheels). The count sits in the bucket. ?cart=lucide." },
  { id: "d", name: "D — Material-style shopping_cart", note: "Material Symbols-style cart: left hook handle, flared basket, rear rail, solid wheels. The count sits in the basket. ?cart=material." },
];

export default function CartVersions() {
  return (
    <main className="wrap cart-versions">
      <h1>Cart shapes — four versions</h1>
      <p className="hint">Preview only. Shape is the question. On a shop: <code>?cart=a</code> (original), <code>b</code> (amazon), <code>c</code> (lucide), <code>d</code> (material), plus optional <code>&amp;cartn=12</code>. Each cell is the real 390px header and a 3× vector zoom of the icon.</p>
      <div className="cv-head">
        {[0, 1, 12].map((n) => <div key={n} className="cv-col-lab">{n}</div>)}
      </div>
      {VERSIONS.map((v) => (
        <section key={v.id} className="cv-shape">
          <div className="cv-meta">
            <h2>{v.name}</h2>
            <p className="hint">{v.note}</p>
          </div>
          <div className="cv-cols">
            {[0, 1, 12].map((n) => (
              <div key={n} className="cv-cell">
                <div className="cv-bar"><Bar n={n} variant={v.id} /></div>
                <div className="cv-zoom" data-zoom={`${v.id}-${n}`}>
                  <span className="cv-zoom-pill">
                    <CartCountIcon n={n} variant={v.id} />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      <style>{`
        .cart-versions{max-width:1250px;padding:24px 24px 48px}
        .cart-versions h1{font-size:22px;margin:0 0 8px}
        .cart-versions h2{font-size:16px;margin:0 0 4px}
        .cart-versions .hint{margin:0 0 12px}
        .cart-versions code{font-size:13px}
        .cv-head{display:grid;grid-template-columns:repeat(3, 390px);gap:16px;margin:20px 0 8px}
        .cv-col-lab{font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--c-muted);padding-left:4px}
        .cv-shape{margin:0 0 28px}
        .cv-meta{margin-bottom:8px}
        .cv-cols{display:grid;grid-template-columns:repeat(3, 390px);gap:16px}
        .cv-cell{display:flex;flex-direction:column;gap:10px}
        .cv-bar{width:390px;background:#fff;border:1px solid #eee;border-radius:8px;overflow:hidden}
        .cv-bar .bar{width:390px;box-sizing:border-box}
        .cv-zoom{display:flex;justify-content:flex-end;padding-right:12px}
        .cv-zoom-pill{display:flex;align-items:center;justify-content:center;width:108px;height:108px;background:var(--c-go);border-radius:18px}
        .cv-zoom-pill .cart-ico{width:72px;height:72px}
      `}</style>
    </main>
  );
}
