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
  const [dense, setDense] = useState(true), [prices, setPrices] = useState(false), [pic, setPic] = useState<{ jpeg: Blob; src: string }>();
  const model = useMemo(() => posterModel(url, until, items, today, { dense, prices }), [url, until, items, today, dense, prices]);
  useEffect(() => {
    let src = "", dead = false;
    import("@/lib/poster-draw").then(({ drawPoster }) => drawPoster(model, { dense, prices })).then((jpeg) => {
      if (!dead) setPic({ jpeg, src: (src = URL.createObjectURL(jpeg)) });
    }).catch(() => onDone(t("poster.fail", lang), "err"));
    return () => { dead = true; URL.revokeObjectURL(src); };
  }, [model]); // eslint-disable-line react-hooks/exhaustive-deps
  async function save() {
    try {
      const { posterPdf } = await import("@/lib/poster-draw");
      const href = URL.createObjectURL(await posterPdf(pic!.jpeg));
      Object.assign(document.createElement("a"), { href, download: `sayonara-poster-${shop}.pdf` }).click();
      onClose();
    } catch { onDone(t("poster.fail", lang), "err"); }
  }
  return (
    <div className="mask drawer" role="dialog" aria-modal="true" aria-label={t("tips.poster", lang)} onClick={onClose}>
      <div className="sheet drawer" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-body">
          <div className="psort-row">
            <LayoutSeg dense={dense} onDense={setDense} />
            <label className="sold-tog"><input type="checkbox" checked={prices} onChange={(e) => setPrices(e.target.checked)} />{t("poster.prices", lang)}</label>
          </div>
          <div className="poster-pic">{pic && <img src={pic.src} alt="" />}</div>
          <p className="sn">{t("poster.print", lang)}</p>
        </div>
        <div className="sheet-actions">
          <button type="button" className="cta go" disabled={!pic} onClick={() => void save()}>{t("poster.save", lang)}</button>
        </div>
      </div>
    </div>
  );
}
