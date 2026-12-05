"use client";
import { useEffect, useState, type ReactNode } from "react";
import { t, useLang } from "@/lib/lang";
import { Money } from "@/components/money";
import { byPrice, type PriceDir } from "@/lib/sale";
import "./photo-layout.css";
import { PLATFORMS, canonPlatform, platformOpts, type Platform } from "@/lib/platforms";

export type PhotoItem = { id: string; name: string; price: number | null; note?: string; photos?: string[]; after?: string };
export { byPrice, type PriceDir };

const PRICE_DIR_KEY = "ss-price-dir";
const DENSE_KEY = "ss-dense";
/** Picked-up 引取済 — hide by default. */
const SHOW_SOLD_KEY = "ss-show-sold";
/** Reserved 予約済 (booked, not yet picked up) — hide by default. */
const SHOW_RESERVED_KEY = "ss-show-reserved";

export const isSold = (i: { sold?: boolean }) => !!i.sold;
/** taken includes sold, so reserved is booked only. */
export const isReserved = (i: { taken?: boolean; sold?: boolean }) => !!i.taken && !i.sold;

export function visibleItems<T extends { taken?: boolean; sold?: boolean }>(
  items: T[], showSold: boolean, showReserved: boolean,
): T[] {
  return items.filter((i) => (i.sold ? showSold : i.taken ? showReserved : true));
}

/** Lang key for the empty-grid hint, or null if nothing is being filtered out. */
export function hiddenHintKey(
  items: { taken?: boolean; sold?: boolean }[], showSold: boolean, showReserved: boolean,
): "filter.hiddenBoth" | "filter.hiddenSold" | "filter.hiddenReserved" | null {
  const hidingSold = !showSold && items.some(isSold);
  const hidingRes = !showReserved && items.some(isReserved);
  if (hidingSold && hidingRes) return "filter.hiddenBoth";
  if (hidingSold) return "filter.hiddenSold";
  if (hidingRes) return "filter.hiddenReserved";
  return null;
}

function useLS(key: string, init: string) {
  const [v, setV] = useState(init);
  useEffect(() => { try { const x = localStorage.getItem(key); if (x != null) setV(x); } catch { /* ignore */ } }, [key]);
  return [v, (n: string) => { setV(n); try { localStorage.setItem(key, n); } catch { /* ignore */ } }] as const;
}

export function usePriceDir(): [PriceDir, (d: PriceDir) => void] {
  const [v, set] = useLS(PRICE_DIR_KEY, "asc");
  return [v === "desc" ? "desc" : "asc", set as (d: PriceDir) => void];
}

export function useDense(): [boolean, (on: boolean) => void] {
  const [v, set] = useLS(DENSE_KEY, "0");
  return [v === "1", (on) => set(on ? "1" : "0")];
}

export function useShowSold(): [boolean, (on: boolean) => void] {
  const [v, set] = useLS(SHOW_SOLD_KEY, "0");
  return [v === "1", (on) => set(on ? "1" : "0")];
}

export function useShowReserved(): [boolean, (on: boolean) => void] {
  const [v, set] = useLS(SHOW_RESERVED_KEY, "0");
  return [v === "1", (on) => set(on ? "1" : "0")];
}

function DensIco({ dense }: { dense?: boolean }) {
  const n = dense ? 3 : 2, m = dense ? 1.25 : 1.5, c = dense ? 3 : 4.5, g = dense ? 1.25 : 2, rx = dense ? 0.6 : 1;
  return (
    <svg width="18" height="18" viewBox="0 0 14 14" aria-hidden="true">
      {Array.from({ length: n * n }, (_, i) => (
        <rect key={i} x={m + (i % n) * (c + g)} y={m + ((i / n) | 0) * (c + g)}
          width={c} height={c} rx={rx} fill="currentColor" />
      ))}
    </svg>
  );
}

export function Seg({ label, opts, value, onPick, className }: {
  label: string; opts: [string, ReactNode, string?][]; value: string; onPick: (v: string) => void;
  className?: string;
}) {
  return (
    <div className={["seg", className].filter(Boolean).join(" ")} role="group" aria-label={label}>
      {opts.map(([v, t, a]) => (
        <button key={v} type="button" className={value === v ? "on" : undefined}
          aria-pressed={value === v} aria-label={a} onClick={() => onPick(v)}>{t}</button>
      ))}
    </div>
  );
}

export function PlatformSeg({ lang, label, value, onPick, order = PLATFORMS }: {
  lang: string; label: string; value: string; onPick: (v: string) => void; order?: readonly Platform[];
}) {
  return (
    <Seg className="platforms" label={label} value={canonPlatform(value) || value}
      onPick={onPick} opts={platformOpts(lang, order)} />
  );
}

export function LayoutSeg({ dense, onDense }: { dense: boolean; onDense: (on: boolean) => void }) {
  const lang = useLang();
  return (
    <Seg label={t("sort.layout", lang)} value={dense ? "1" : "0"} onPick={(v) => onDense(v === "1")}
      opts={[["0", <DensIco />, t("sort.spacious", lang)], ["1", <DensIco dense />, t("sort.dense", lang)]]} />
  );
}

export function ListingTools({
  dir, onDir, dense, onDense, showSold, onShowSold, showReserved, onShowReserved,
}: {
  dir: PriceDir; onDir: (d: PriceDir) => void;
  dense: boolean; onDense: (on: boolean) => void;
  showSold: boolean; onShowSold: (on: boolean) => void;
  showReserved: boolean; onShowReserved: (on: boolean) => void;
}) {
  const lang = useLang();
  return (
    <div className="psort-row">
      <LayoutSeg dense={dense} onDense={onDense} />
      <Seg label={t("sort.price", lang)} value={dir} onPick={(v) => onDir(v as PriceDir)}
        opts={[["asc", t("sort.asc", lang)], ["desc", t("sort.desc", lang)]]} />
      <div className="sold-togs">
        <label className="sold-tog">
          <input type="checkbox" checked={showReserved} onChange={(e) => onShowReserved(e.target.checked)} />
          {t("filter.reserved", lang)}
        </label>
        <label className="sold-tog">
          <input type="checkbox" checked={showSold} onChange={(e) => onShowSold(e.target.checked)} />
          {t("filter.sold", lang)}
        </label>
      </div>
    </div>
  );
}

function labelName(name: string) {
  const t = (name || "").trim();
  return t || "無題";
}

function MultiPhotoHint({ count }: { count: number }) {
  if (count < 2) return null;
  return (
    <span className="xmore" aria-hidden="true" title={`${count} photos`}>
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <rect x="3.5" y="1.5" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.2" opacity=".55" />
        <rect x="1.5" y="3.5" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.2" fill="rgba(0,0,0,.35)" />
      </svg>
    </span>
  );
}

function PhotoCard({
  item, onClick, className = "", disabled, dense,
}: {
  item: PhotoItem; onClick?: () => void; className?: string; disabled?: boolean; dense?: boolean;
}) {
  const photos = item.photos || [];
  const src = photos[0];
  if (!src) return null;
  const cls = className ? ` ${className}` : "";
  const name = labelName(item.name);
  const n = photos.length;
  const aria = n > 1 ? `${name}, ${n} photos` : name;

  const later = !!item.after;
  return (
    <button type="button" disabled={disabled} aria-label={aria} onClick={onClick}
      className={`xcard${dense ? " dense" : ""}${later ? " later" : ""}${cls}`}>
      <div className="xphoto" data-after={item.after || undefined}>
        <img src={src} alt="" loading="lazy" decoding="async" />
        <MultiPhotoHint count={n} />
      </div>
      {!dense && (
        <div className="xmeta">
          <div className="xprice"><Money of={item.price} /></div>
          <div className={`xname${!item.name?.trim() ? " empty" : ""}`}>{name}</div>
        </div>
      )}
    </button>
  );
}

function TextTile({
  item, onClick, className = "", disabled, dense,
}: {
  item: PhotoItem; onClick?: () => void; className?: string; disabled?: boolean; dense?: boolean;
}) {
  const name = labelName(item.name);
  const cls = className ? ` ${className}` : "";
  const later = !!item.after;
  return (
    <button type="button" disabled={disabled} aria-label={name} onClick={onClick}
      className={`xtxt${dense ? " dense" : ""}${later ? " later" : ""}${cls}`}
      data-after={item.after || undefined}>
      {!dense && <span className="xprice"><Money of={item.price} /></span>}
      <span className={`xname${!item.name?.trim() ? " empty" : ""}`}>{name}</span>
    </button>
  );
}

type ListProps<T extends PhotoItem> = {
  items: T[];
  onSelect?: (item: T) => void;
  classNameFor?: (item: T) => string;
  disabledFor?: (item: T) => boolean;
  dense?: boolean;
};

export function Listings<T extends PhotoItem>(p: ListProps<T>) {
  const withPh: T[] = [];
  const noPh: T[] = [];
  for (const i of p.items) ((i.photos || []).length ? withPh : noPh).push(i);
  const props = (item: T) => ({
    item, dense: p.dense, className: p.classNameFor?.(item), disabled: p.disabledFor?.(item),
    onClick: p.onSelect ? () => p.onSelect!(item) : undefined,
  });
  return (
    <>
      {withPh.length > 0 && (
        <div className={`xgrid${p.dense ? " dense" : ""}`}>
          {withPh.map((item) => <PhotoCard key={item.id} {...props(item)} />)}
        </div>
      )}
      {noPh.length > 0 && (
        <div className={`xgrid text${p.dense ? " dense" : ""}`}>
          {noPh.map((item) => <TextTile key={item.id} {...props(item)} />)}
        </div>
      )}
    </>
  );
}
