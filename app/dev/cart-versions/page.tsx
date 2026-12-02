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
  { id: "a", name: "A — In-basket numeral", note: "The count sits inside the cart body in the same color and weight as the icon stroke. Empty still shows a 0. No badge." },
  { id: "b", name: "B — White cart, brand cutout", note: "The icon is white on the orange pill. At 0 it is an outline with a white 0; when the cart has items the basket fills white and the numeral is punched through in brand orange." },
  { id: "c", name: "C — Open tote", note: "A shopping bag with an open top, drawn as a typographic well. More room for 12 than the cart, numeral in the stroke color. Same 0 treatment, no badge." },
];

export default function CartVersions() {
  return (
    <main className="wrap cart-versions">
      <h1>Cart count — three versions</h1>
      <p className="hint">Preview only. On a shop, add <code>?cart=a</code>, <code>?cart=b</code>, or <code>?cart=c</code> (and <code>&amp;cartn=12</code> to force a count).</p>
      {VERSIONS.map((v) => (
        <section key={v.id}>
          <h2>{v.name}</h2>
          <p className="hint">{v.note}</p>
          <div className="cv-rows">
            {[0, 1, 12].map((n) => (
              <div key={n} className="cv-row">
                <div className="cv-lab">{n}</div>
                <div className="cv-bar"><Bar n={n} variant={v.id} /></div>
              </div>
            ))}
          </div>
        </section>
      ))}
      <style>{`
        .cart-versions{max-width:460px;padding:20px 20px 40px}
        .cart-versions h1{font-size:20px;margin:0 0 8px}
        .cart-versions h2{font-size:16px;margin:28px 0 6px}
        .cart-versions .hint{margin:0 0 12px}
        .cart-versions code{font-size:13px}
        .cv-rows{display:flex;flex-direction:column;gap:8px}
        .cv-row{display:flex;align-items:center;gap:10px}
        .cv-lab{flex:0 0 28px;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--c-muted)}
        .cv-bar{flex:0 0 390px;width:390px;background:#fff;border:1px solid #eee;border-radius:8px;overflow:hidden}
        .cv-bar .bar{width:390px;box-sizing:border-box}
      `}</style>
    </main>
  );
}
