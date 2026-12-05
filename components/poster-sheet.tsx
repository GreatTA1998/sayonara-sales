"use client";
import { useEffect, useMemo, useState } from "react";
import { t, useLang } from "@/lib/lang";
import { posterModel, type PosterIn } from "@/lib/poster";
import { useBodyScrollLock } from "@/components/snack";
import { LayoutSeg } from "@/components/photo-listing";

export function PosterSheet({ url, until, items, today, shop, onClose, onDone }: {
  url: string; until?: string; items: PosterIn[]; today: string; shop: string; onClose: () => void; onDone: (msg: string, kind: "err") => void;
}) {
  const lang = useLang();
  useBodyScrollLock(true);
  const [dense, setDense] = useState(true), [prices, setPrices] = useState(false), [pic, setPic] = useState<{ jpeg: Blob; pdf: Blob; src: string }>();
  const model = useMemo(() => posterModel(url, until, items, today, { dense, prices }), [url, until, items, today, dense, prices]);
  useEffect(() => {
    let src = "", dead = false;
    import("@/lib/poster-draw").then(({ drawPoster, posterPdf }) =>
      drawPoster(model, { dense, prices }).then(async (jpeg) => {
        const pdf = await posterPdf(jpeg);
        if (!dead) setPic({ jpeg, pdf, src: (src = URL.createObjectURL(jpeg)) });
      })).catch(() => onDone(t("poster.fail", lang), "err"));
    return () => { dead = true; URL.revokeObjectURL(src); };
  }, [model]); // eslint-disable-line react-hooks/exhaustive-deps
  async function save(kind: "jpeg" | "pdf") {
    if (!pic) return;
    const file = new File([kind === "pdf" ? pic.pdf : pic.jpeg], `sayonara-poster-${shop}.${kind === "pdf" ? "pdf" : "jpg"}`, { type: kind === "pdf" ? "application/pdf" : "image/jpeg" });
    try {
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    } catch (e) { if ((e as { name?: string }).name === "AbortError") return; }
    const href = URL.createObjectURL(file);
    Object.assign(document.createElement("a"), { href, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(href), 60000);
  }
  return (
    <div className="mask drawer" role="dialog" aria-modal="true" aria-label={t("tips.poster", lang)} onClick={onClose}>
      <div className="sheet drawer" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-body">
          <div className="psort-row">
            <LayoutSeg dense={dense} onDense={setDense} />
            <label className="sold-tog"><input type="checkbox" checked={prices} onChange={(e) => setPrices(e.target.checked)} />{t("poster.prices", lang)}</label>
          </div>
          <div className="poster-pic">{pic && <img src={pic.src} alt="" width={210} height={297} />}</div>
          <p className="sn">{t("poster.print", lang)}</p>
        </div>
        <div className="sheet-actions dual">
          <button type="button" className="cta soft" disabled={!pic} onClick={() => void save("jpeg")}>{t("poster.image", lang)}</button>
          <button type="button" className="cta soft" disabled={!pic} onClick={() => void save("pdf")}>{t("poster.save", lang)}</button>
        </div>
      </div>
    </div>
  );
}
