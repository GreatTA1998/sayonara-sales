"use client";
import { useEffect, useRef, useState } from "react";
import { t, useLang } from "@/lib/lang";
import { isPriceDraft } from "@/lib/money";
import { priceOf } from "@/lib/store";

export type Shot = { url: string; file: File };
export type GroupOut = { files: File[]; name: string; price: number | null };
type Draft = { name: string; price: string };
type Over = { row: number | "new"; at: number };
type Drag = { ph: Shot; x: number; y: number; over: Over | null };

/** Where `ph` lands: row (or a new one), index in that row. Rows left empty vanish. */
function place(rows: Shot[][], ph: Shot, o: Over): Shot[][] {
  const from = rows.findIndex((r) => r.includes(ph));
  const i = rows[from].indexOf(ph);
  if (o.row === "new" && rows[from].length === 1) return rows;
  const next = rows.map((r) => r.slice());
  next[from].splice(i, 1);
  if (o.row === "new") next.push([ph]);
  else next[o.row].splice(o.row === from && i < o.at ? o.at - 1 : o.at, 0, ph);
  return next.filter((r) => r.length);
}

/** Keep name and price attached to the row's lead photo when groups move or vanish. */
function draftsFor(next: Shot[][], prev: Shot[][], prevDrafts: Draft[]) {
  return next.map((row) => {
    const i = prev.findIndex((r) => r[0]?.url === row[0]?.url);
    return i >= 0 ? prevDrafts[i] : { name: "", price: "" };
  });
}

/** Step 2: one row per listing, each owning its photos. Pointer-event drag (mouse: instant, touch: press and hold). */
export default function PhotoGroup({ shots, onBack, onList }: {
  shots: Shot[];
  onBack: (left: Shot[]) => void;
  onList: (groups: GroupOut[]) => void;
}) {
  const lang = useLang();
  const [rows, setRows] = useState<Shot[][]>(() => shots.map((s) => [s]));
  const [drafts, setDrafts] = useState<Draft[]>(() => shots.map(() => ({ name: "", price: "" })));
  const [drag, setDrag] = useState<Drag | null>(null);
  const g = useRef<{ id: number; ph: Shot; sx: number; sy: number; on: boolean; timer: number; begin: () => void } | null>(null);
  const over = useRef<Over | null>(null);
  const body = useRef<HTMLDivElement>(null);

  function setGroups(fn: (r: Shot[][]) => Shot[][]) {
    setRows((r) => {
      const next = fn(r);
      setDrafts((d) => draftsFor(next, r, d));
      return next;
    });
  }

  // Once a touch drag has begun, stop the page from scrolling under the finger.
  useEffect(() => {
    const stop = (e: TouchEvent) => { if (g.current?.on) e.preventDefault(); };
    document.addEventListener("touchmove", stop, { passive: false });
    return () => document.removeEventListener("touchmove", stop);
  }, []);

  function hit(x: number, y: number, ph: Shot) {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-row]");
    let o: Over | null = null;
    if (el?.dataset.row === "new") o = { row: "new", at: 0 };
    else if (el) {
      const ths = Array.from(el.querySelectorAll<HTMLElement>("[data-th]"));
      let at = 0;
      ths.forEach((th, k) => {
        const r = th.getBoundingClientRect();
        if (y > r.bottom || (y >= r.top && x > r.left + r.width / 2)) at = k + 1;
      });
      o = { row: Number(el.dataset.row), at };
    }
    over.current = o;
    setDrag({ ph, x, y, over: o });
    const b = body.current?.getBoundingClientRect();
    if (b && y < b.top + 70) body.current!.scrollTop -= 12;
    else if (b && y > b.bottom - 70) body.current!.scrollTop += 12;
  }

  function down(e: React.PointerEvent<HTMLElement>, ph: Shot) {
    if ((e.target as HTMLElement).closest(".pg-del")) return;
    const el = e.currentTarget;
    const s = { id: e.pointerId, ph, sx: e.clientX, sy: e.clientY, on: false, timer: 0, begin: () => {} };
    g.current = s;
    s.begin = () => {
      if (g.current !== s) return;
      s.on = true;
      el.setPointerCapture(s.id);
      hit(s.sx, s.sy, ph);
    };
    if (e.pointerType === "touch") s.timer = window.setTimeout(s.begin, 220);
  }

  function move(e: React.PointerEvent) {
    const s = g.current;
    if (!s || e.pointerId !== s.id) return;
    const d = Math.hypot(e.clientX - s.sx, e.clientY - s.sy);
    if (!s.on) {
      if (e.pointerType === "touch") { if (d > 8) { clearTimeout(s.timer); g.current = null; } return; }
      if (d < 4) return;
      s.begin();
    }
    hit(e.clientX, e.clientY, s.ph);
  }

  function up() {
    const s = g.current;
    if (!s) return;
    clearTimeout(s.timer);
    g.current = null;
    const o = over.current;
    over.current = null;
    setDrag(null);
    if (s.on && o) setGroups((r) => place(r, s.ph, o));
  }

  function del(ph: Shot) {
    URL.revokeObjectURL(ph.url);
    setGroups((r) => r.map((x) => x.filter((p) => p !== ph)).filter((x) => x.length));
  }

  return (
    <div className="scam" role="dialog" aria-modal="true" aria-label={t("pg.title", lang)}>
      <header className="scam-h">
        <button type="button" className="scam-x" aria-label="戻る" onClick={() => onBack(rows.flat())}>‹</button>
        <span className="scam-title">{t("pg.title", lang)}<small>{t("pg.hint", lang)}</small></span>
        <span className="scam-x" aria-hidden="true" />
      </header>

      <div className="pg-body" ref={body}>
        {rows.map((row, ri) => (
          <div key={row[0].url} data-row={ri} className={`pg-row named${drag?.over?.row === ri ? " over" : ""}`}>
            <div className="pg-head">
              <span className="pg-n">{ri + 1}</span>
              <input className="pg-name" type="text" value={drafts[ri]?.name || ""}
                placeholder={t("pg.item", lang, { n: ri + 1 })} aria-label={t("pg.name", lang)}
                onChange={(e) => setDrafts((d) => d.map((v, i) => (i === ri ? { ...v, name: e.target.value } : v)))} />
              <input className="pg-price" type="text" inputMode="text" pattern="-?[0-9]*" autoComplete="off"
                value={drafts[ri]?.price || ""} placeholder="¥" aria-label={t("pg.price", lang)}
                onChange={(e) => { if (isPriceDraft(e.target.value)) setDrafts((d) => d.map((v, i) => (i === ri ? { ...v, price: e.target.value } : v))); }} />
            </div>
            <div className="pg-photos">
              {row.map((ph, k) => (
                <span key={ph.url} data-th className={`pg-th${drag?.ph === ph ? " lift" : ""}${drag?.over?.row === ri && drag.over.at === k ? " ins" : ""}${drag?.over?.row === ri && drag.over.at === row.length && k === row.length - 1 ? " ins-end" : ""}`}
                  onPointerDown={(e) => down(e, ph)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                  <img src={ph.url} alt="" draggable={false} />
                  <button type="button" className="pg-del" aria-label={t("pg.del", lang)} onClick={() => del(ph)}>×</button>
                </span>
              ))}
            </div>
          </div>
        ))}
        {drag ? <div data-row="new" className={`pg-new${drag.over?.row === "new" ? " over" : ""}`}>＋</div> : null}
      </div>

      <div className="pg-foot">
        <button type="button" className="cta go" disabled={!rows.length}
          onClick={() => onList(rows.map((r, i) => ({ files: r.map((p) => p.file), name: (drafts[i]?.name || "").trim(), price: priceOf(drafts[i]?.price) })))}>{t("pg.list", lang, { n: rows.length })}</button>
      </div>

      {drag && <img className="pg-ghost" src={drag.ph.url} alt="" style={{ transform: `translate(${drag.x - 36}px,${drag.y - 36}px)` }} />}
    </div>
  );
}
