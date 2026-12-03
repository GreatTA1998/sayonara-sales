import { t } from "@/lib/lang";

/** Soft-login and checkout 連絡方法. Facebook first, Jimoty last (listed but not usable). */
export const PLATFORMS = ["facebook", "line", "craigslist", "jimoty"] as const;
export type Platform = typeof PLATFORMS[number];

export function platformOpts(lang: string, order: readonly Platform[] = PLATFORMS): [Platform, string][] {
  return order.map((id) => [id, t(`login.${id}`, lang)]);
}
