import { priceOf } from "@/lib/store";

/** Minimal snap slices — no writes; display states as-is. */
export type RecapItem = { id: string; price?: number | null; claimId?: string | null };
export type RecapClaim = {
  id: string; status: string; itemIds: string[];
  contact?: string; lineUid?: string; buyerUid?: string;
};
export type RecapStats = {
  people: number; avgItems: number; soldYen: number; soldN: number; totalN: number;
};

/** Distinct request senders: lineUid → buyerUid → contact → claim id. Skip cancelled. */
function whoKey(c: RecapClaim) {
  return c.lineUid || c.buyerUid || (c.contact || "").trim() || c.id;
}

/** Client-only sale recap from listings + claims snapshot. 引取済 = picked_up only. */
export function recapStats(items: RecapItem[], claims: RecapClaim[]): RecapStats {
  const live = claims.filter((c) => c.status !== "cancelled");
  const people = new Set(live.map(whoKey)).size;
  const avgItems = live.length
    ? Math.round((live.reduce((n, c) => n + c.itemIds.length, 0) / live.length) * 10) / 10
    : 0;
  const sold = items.filter((it) => {
    const c = it.claimId ? claims.find((x) => x.id === it.claimId) : undefined;
    return c?.status === "picked_up";
  });
  return {
    people,
    avgItems,
    soldYen: sold.reduce((n, it) => n + (priceOf(it.price) ?? 0), 0),
    soldN: sold.length,
    totalN: items.length,
  };
}

export function recapShareText(s: RecapStats, ja: boolean) {
  const yen = `¥${s.soldYen.toLocaleString("ja-JP")}`;
  if (ja) {
    return `うちのサヨナラセール振り返り\n来てくれた人 ${s.people}人\n1回あたり平均 ${s.avgItems}点\n売れた合計 ${yen}\n新しい家へ ${s.soldN}/${s.totalN}点\n#sayonara #お引越しセール`;
  }
  return `My Sayonara sale recap\nPeople who came: ${s.people}\nAvg items/request: ${s.avgItems}\nTotal sold: ${yen}\nNew homes: ${s.soldN}/${s.totalN}\n#sayonara #moveoutsale`;
}
