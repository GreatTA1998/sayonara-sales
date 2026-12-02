import { t } from "@/lib/lang";

/** Soft-login platforms (Craigslist first). Jimoty is listed but not usable. */
export const PLATFORMS = ["craigslist", "facebook", "line", "jimoty"] as const;
export type Platform = typeof PLATFORMS[number];

/** Checkout 連絡方法: LINE primary, Jimoty last. Same set as `PLATFORMS`. */
export const CHECKOUT_PLATFORMS = ["line", "craigslist", "facebook", "jimoty"] as const satisfies readonly Platform[];

export function platformOpts(lang: string, order: readonly Platform[] = PLATFORMS): [Platform, string][] {
  return order.map((id) => [id, t(`login.${id}`, lang)]);
}
