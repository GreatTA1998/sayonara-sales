import { isPay, money } from "@/lib/money";

/** Green +¥n when the seller pays the buyer; otherwise plain text. */
export function Money({ of: p }: { of: number | null }) {
  const t = money(p);
  return isPay(p) ? <span className="pay">{t}</span> : t;
}
