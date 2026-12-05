"use client";
import { useEffect, useMemo, useState } from "react";
import { t, useLang } from "@/lib/lang";
import { POSTER_H, POSTER_W, posterModel, type PosterIn } from "@/lib/poster";
import { useBodyScrollLock } from "@/components/snack";
import { LayoutSeg } from "@/components/photo-listing";

export function PosterSheet({ url, until, items, today, shop, onClose, onDone }: {
  url: string; until?: string; items: PosterIn[]; today: string; shop: string; onClose: () => void; onDone: (msg: string, kind: "err") => void;
}) {
  const lang = useLang();
  useBodyScrollLock(true);
  const [dense, setDense] = useState(true), [prices, setPrices] = useState(false), [pic, setPic] = useState<{ file: File; src: string }>();
  const model = useMemo(() => posterModel(url, until, items, today, { dense, prices }), [url, until, items, today, dense, prices]);
  useEffect(() => {
    let src = "", dead = false;
    import("@/lib/poster-draw").then(({ drawPoster }) => drawPoster(model, { dense, prices })).then((jpeg) => {
      const file = new File([jpeg], `sayonara-poster-${shop}.jpg`, { type: "image/jpeg" });
      if (!dead) setPic({ file, src: (src = URL.createObjectURL(jpeg)) });
    }).catch(() => onDone(t("poster.fail", lang), "err"));
    return () => { dead = true; URL.revokeObjectURL(src); };
  }, [model]); // eslint-disable-line react-hooks/exhaustive-deps
  async function save() {
    if (!pic) return;
    try {
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [pic.file] })) { await navigator.share({ files: [pic.file] }); return; }
    } catch (e) { if ((e as { name?: string }).name === "AbortError") return; }
    const href = URL.createObjectURL(pic.file);
    Object.assign(document.createElement("a"), { href, download: pic.file.name }).click();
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
          <div className="poster-pic">{pic && <img src={pic.src} alt="" width={POSTER_W} height={POSTER_H} />}</div>
        </div>
        <div className="sheet-actions">
          <button type="button" className="cta go" disabled={!pic} onClick={() => void save()}>{t("poster.save", lang)}</button>
          <p className="sn">{t("poster.print", lang)}</p>
        </div>
      </div>
    </div>
  );
}
