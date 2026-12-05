"use client";
import { useMemo, useState } from "react";
import { useSheetVisualViewport } from "@/components/snack";
import { dayLbl } from "@/lib/days";
import { Money } from "@/components/money";
import { isPriceDraft } from "@/lib/money";
import {
  claimAddBlock, claimAddHard, holderStatus, priceOf, searchItems, slotTime,
  type Claim, type Item, type Store,
} from "@/lib/store";

const MAX = 8;

function statusLbl(it: Item, hard: string | null, soft: string | null) {
  if (hard) return hard;
  if (it.paused) return "未掲載";
  if (soft) return soft;
  return "受付中";
}

/** Focused add mode: search + pinned create row, matches below. */
export function ClaimAddItems({ claim, shop, busy, open, onOpenChange, onAdd, onCreate }: {
  claim: Pick<Claim, "id" | "day" | "itemIds">; shop: Pick<Store, "items" | "claims">; busy: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (it: Item, opts: { force: boolean; cancelEmpty: boolean }) => void;
  onCreate: (draft: { name: string; price: number | null }) => void | Promise<void>;
}) {
  const [q, setQ] = useState("");
  const [priceRaw, setPriceRaw] = useState("");
  useSheetVisualViewport(open, ".sheet.drawer.claim-sheet");
  const rows = useMemo(() => (
    searchItems(shop.items, q).map((it) => {
      const holder = holderStatus(shop, it);
      return { it, hard: claimAddHard(it, claim, holder), soft: claimAddBlock(it, claim, holder) };
    })
  ), [shop, claim, q]);
  if (!open) {
    return <button type="button" className="claim-add-open" onClick={() => onOpenChange(true)}>＋ 品目を追加</button>;
  }
  const shown = rows.filter((r) => r.hard !== "追加済み").slice(0, MAX);
  const name = q.trim();
  const canCreate = !!name;
  /** Confirm only when moving an item off another open request. Paused / early = one tap. */
  function pick(it: Item, soft: string | null) {
    const held = !!(it.claimId && it.claimId !== claim.id);
    const other = held ? shop.claims.find((c) => c.id === it.claimId) : undefined;
    const moving = !!(other && ["requested", "booked"].includes(other.status));
    if (!moving) {
      onAdd(it, { force: !!soft, cancelEmpty: false });
      return;
    }
    const label = it.name?.trim() || "無題";
    const left = other!.itemIds.filter((x) => x !== it.id).length;
    const cancelEmpty = left === 0;
    const msg = `「${label}」は${other!.contact || "別の買い手"}さんの依頼（${dayLbl(other!.day)} ${slotTime(other!.slot) || ""}）にあります。こちらに移しますか？`
      + (cancelEmpty ? "\n移すとその依頼は品目がなくなり、キャンセルされます。" : "");
    if (window.confirm(msg)) onAdd(it, { force: true, cancelEmpty });
  }
  async function create() {
    if (!canCreate || busy) return;
    await onCreate({ name, price: priceOf(priceRaw) });
    setQ("");
    setPriceRaw("");
  }
  function close() {
    onOpenChange(false);
    setQ("");
    setPriceRaw("");
  }
  return (
    <div className="claim-add" role="group" aria-label="品目を追加">
      <div className="claim-add-bar">
        <input type="search" value={q} autoFocus placeholder="品目名で検索" aria-label="品目名で検索"
          autoComplete="off" enterKeyHint="search"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void create(); } }} />
        <button type="button" aria-label="閉じる" onClick={close}>✕</button>
      </div>
      {canCreate ? (
        <div className="claim-add-new">
          <button type="button" disabled={busy} onClick={() => void create()}>
            ＋「{name}」を新規追加
          </button>
          <input type="text" inputMode="text" pattern="-?[0-9]*" autoComplete="off" enterKeyHint="done"
            placeholder="価格" aria-label="価格（任意）" value={priceRaw}
            onChange={(e) => { if (isPriceDraft(e.target.value)) setPriceRaw(e.target.value); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void create(); } }} />
        </div>
      ) : null}
      <ul className="claim-add-list">
        {shown.map(({ it, hard, soft }) => (
          <li key={it.id}>
            <button type="button" disabled={!!hard || busy} onClick={() => pick(it, soft)}>
              <span className="n">{it.name?.trim() || "無題"}</span>
              <span className="p">{it.price != null ? <Money of={it.price} /> : ""}</span>
              <span className="s">{statusLbl(it, hard, soft)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
