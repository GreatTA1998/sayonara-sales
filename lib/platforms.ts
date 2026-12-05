import { isJa } from "@/lib/lang";

/** Shared contact-platform tabs: checkout, soft-login, seller settings, reservation display. */
export const PLATFORMS = ["facebook", "line", "email", "jimoty", "other"] as const;
export type Platform = typeof PLATFORMS[number];

/** Historical checkout / comment / soft-login id; treat as email. */
export type LegacyPlatform = "craigslist";

type Copy = readonly [string, string];

export type FieldSpec = {
  label: Copy;
  placeholder: Copy;
  type: "text" | "email" | "url" | "tel";
  inputMode: "text" | "email" | "url" | "tel";
  autoComplete: string;
};

const ja = (lang: string, p: Copy) => (isJa(lang) ? p[0] : p[1]);

/** Buyer checkout + soft-login identity. Seller shop profile (how to reach the seller) differs. */
export const PLATFORM: Record<Platform, {
  label: Copy;
  buyer: FieldSpec;
  seller: FieldSpec;
  /** email keeps the existing `craigslist` shop field (no data migration). */
  shopKey: "facebookUrl" | "lineInviteUrl" | "craigslist" | "jimotyUrl" | "otherUrl";
}> = {
  facebook: {
    label: ["Facebook", "Facebook"],
    buyer: { label: ["Facebook名", "Facebook name"], placeholder: ["表示名", "Display name"], type: "text", inputMode: "text", autoComplete: "nickname" },
    seller: { label: ["Facebook Marketplace", "Facebook Marketplace"], placeholder: ["投稿またはプロフィールURL", "Post or profile URL"], type: "url", inputMode: "url", autoComplete: "url" },
    shopKey: "facebookUrl",
  },
  line: {
    label: ["LINE", "LINE"],
    buyer: { label: ["LINE名", "LINE name"], placeholder: ["表示名", "Display name"], type: "text", inputMode: "text", autoComplete: "nickname" },
    seller: { label: ["LINE招待リンク", "LINE invite link"], placeholder: ["https://line.me/ti/p/…", "https://line.me/ti/p/…"], type: "url", inputMode: "url", autoComplete: "off" },
    shopKey: "lineInviteUrl",
  },
  email: {
    label: ["メール", "Email"],
    buyer: { label: ["メールアドレス", "Email address"], placeholder: ["", ""], type: "email", inputMode: "email", autoComplete: "email" },
    // type=text so an existing Craigslist handle can still be edited.
    seller: { label: ["メールアドレス", "Email address"], placeholder: ["you@example.com", "you@example.com"], type: "text", inputMode: "email", autoComplete: "email" },
    shopKey: "craigslist",
  },
  jimoty: {
    label: ["ジモティー", "Jimoty"],
    buyer: { label: ["ジモティー名", "Jimoty name"], placeholder: ["表示名", "Display name"], type: "text", inputMode: "text", autoComplete: "nickname" },
    seller: { label: ["ジモティープロフィール", "Jimoty profile"], placeholder: ["https://jmty.jp/…", "https://jmty.jp/…"], type: "url", inputMode: "url", autoComplete: "url" },
    shopKey: "jimotyUrl",
  },
  other: {
    label: ["その他", "Other"],
    buyer: { label: ["連絡先（サービス名とID）", "Contact (service and ID)"], placeholder: ["Instagram @...", "Instagram @..."], type: "text", inputMode: "text", autoComplete: "off" },
    seller: { label: ["その他の連絡先", "Other contact"], placeholder: ["URLまたは連絡先", "URL or contact"], type: "url", inputMode: "url", autoComplete: "url" },
    shopKey: "otherUrl",
  },
};

export const PHONE_FIELD: FieldSpec = {
  label: ["電話番号", "Phone number"],
  placeholder: ["080-0000-0000", "080-0000-0000"],
  type: "tel", inputMode: "tel", autoComplete: "tel",
};

/** craigslist → email; anything else is unchanged. */
export function canonPlatform(id: string | undefined | null): string {
  if (!id) return "";
  return id === "craigslist" ? "email" : id;
}

export function platformLabel(id: string | undefined | null, lang: string): string {
  const c = canonPlatform(id);
  if (c === "phone") return ja(lang, ["電話", "Phone"]);
  if ((PLATFORMS as readonly string[]).includes(c)) return ja(lang, PLATFORM[c as Platform].label);
  return id || "";
}

export function platformOpts(lang: string, order: readonly Platform[] = PLATFORMS): [Platform, string][] {
  return order.map((id) => [id, ja(lang, PLATFORM[id].label)]);
}

export function fieldCopy(spec: FieldSpec, lang: string) {
  return {
    label: ja(lang, spec.label),
    placeholder: ja(lang, spec.placeholder),
    type: spec.type,
    inputMode: spec.inputMode,
    autoComplete: spec.autoComplete,
  };
}

export function buyerField(id: string, lang: string) {
  const c = canonPlatform(id);
  return (PLATFORMS as readonly string[]).includes(c) ? fieldCopy(PLATFORM[c as Platform].buyer, lang) : null;
}

export function sellerField(id: string, lang: string) {
  const c = canonPlatform(id);
  if (c === "phone") return fieldCopy(PHONE_FIELD, lang);
  return (PLATFORMS as readonly string[]).includes(c) ? fieldCopy(PLATFORM[c as Platform].seller, lang) : null;
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
