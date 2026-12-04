/** Helpers for a one-click neighbor poster (A4, convenience-store print). */

export type PosterItem = {
  id: string;
  name: string;
  price: number | null;
  photo?: string;
  /** Optional short print label when the shop name is 無題 or a long catalog title. */
  displayName?: string;
  paused?: boolean;
  taken?: boolean;
  sold?: boolean;
};

export type PosterShop = {
  slug: string;
  url: string;
  area: string;
  pickupTo: string; // YYYY-MM-DD
  brand?: string;
};

export const POSTER_URL = (slug: string) => `https://sayonara.tokyo/s/${slug}`;

/** Grid shows this many photos; list / tabs use their own caps. */
export const POSTER_CAPS = { grid: 6, list: 14, tabs: 6 } as const;

const SHORT: Record<string, string> = {
  "ヤマザキ paper towel holder": "ヤマザキ ペーパータオルホルダー",
  "ヤマザキ hanger": "ヤマザキ ハンガー",
  "青山デカーボ コジコジ缶（空き缶）さくらももこ": "青山デカーボ コジコジ缶",
  "フォートナム＆メイソン ミニ メリーゴーランド オルゴール缶（空き缶）": "フォートナム オルゴール缶",
};

/** 受付中 only: not paused, not 予約済, not 引取済. 依頼中 stays on the poster. */
export function posterOpenItems<T extends PosterItem>(items: T[]): T[] {
  return items.filter((i) => !i.paused && !i.taken && !i.sold);
}

export function posterPrice(price: number | null | undefined): string {
  if (price == null) return "要相談";
  if (price === 0) return "無料";
  return `¥${price.toLocaleString("ja-JP")}`;
}

/** Short print name. Never invent a product; only trim known long catalog titles or 無題 fallbacks. */
export function posterDisplayName(item: Pick<PosterItem, "name" | "displayName">): string {
  const raw = (item.displayName || item.name || "").trim();
  if (item.displayName) return item.displayName.trim();
  if (SHORT[item.name]) return SHORT[item.name];
  if (raw.length > 28) {
    const cut = raw.slice(0, 26).replace(/[、,（(\s]+$/, "");
    return `${cut}…`;
  }
  return raw || "（無題）";
}

export function pickupLabel(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return ymd;
  return `${Number(m[2])}/${Number(m[3])}まで`;
}

export function capItems<T>(items: T[], cap: number): { shown: T[]; hidden: number } {
  if (items.length <= cap) return { shown: items, hidden: 0 };
  return { shown: items.slice(0, cap), hidden: items.length - cap };
}

export const posterCopy = {
  kicker: "譲ります",
  headline: "引っ越しセール",
  en: "Moving sale in Meguro. Pickup by December 8.",
  enLine: (area: string, until: string) =>
    `Moving sale in ${area.replace(/区$/, "")}. Pickup by ${until.replace("まで", "")}.`,
  cta: "QRコードを読み取ると、受付中の品が見られ、引き取りを依頼できます。受け渡しは期限まで。",
  ctaWithDate: (until: string) =>
    `QRコードを読み取ると、受付中の品が見られ、引き取りを依頼できます。受け渡しは${until}。`,
  enCta: "Scan to see what’s still available and request a pickup.",
  more: (n: number) => `ほか ${n}点はQRから`,
  urlLabel: (slug: string) => `sayonara.tokyo/s/${slug}`,
  foot: "品は変わることがあります。いま受付中のものはQRからご確認ください。",
  tab: "受付中を見る",
} as const;

/** Prefer larger / more distinctive pieces first on a photo poster; fall back to given order. */
export function featuredOrder<T extends { id: string }>(items: T[], preferIds: string[]): T[] {
  const rank = new Map(preferIds.map((id, i) => [id, i]));
  return [...items].sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id)! : preferIds.length;
    const rb = rank.has(b.id) ? rank.get(b.id)! : preferIds.length;
    return ra - rb;
  });
}
