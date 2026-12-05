/** Buyer-facing yen. A negative price is a payout: +¥500, never a minus. */
export function money(p: number | null): string {
  if (p == null) return "要相談";
  if (p < 0) return `+¥${(-p).toLocaleString("ja-JP")}`;
  return `¥${p.toLocaleString("ja-JP")}`;
}

export const isPay = (p: number | null | undefined): p is number => p != null && p < 0;

export const PAY_COLOR = "#1a8a3c";

/** Allow "", "-", and integers while typing a price (iOS numeric keypad has no minus). */
export const isPriceDraft = (v: string) => v === "" || v === "-" || /^-?\d+$/.test(v);
