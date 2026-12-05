/** Soft platform name → one shop. Hard login = LINE OAuth (ss-line-uid). */
const JIMOTY_KEY = "ss-jimoty-name";
const LINE_KEY = "ss-line-name";
const FB_KEY = "ss-facebook-name";
/** Also used for the メール soft-login (legacy key; no migration). */
const CL_KEY = "ss-craigslist-name";
const OTHER_KEY = "ss-other-name";
const NAME_KEYS = [JIMOTY_KEY, LINE_KEY, FB_KEY, CL_KEY, OTHER_KEY] as const;
const ID_KEY = "ss-shop-id";
const MAP_KEY = "ss-shop-map";
const UID_KEY = "ss-line-uid";
const UID_MAP = "ss-line-uid-map";
export const AUTH_EVT = "ss-auth";

export const ELTON_ID = "elton";
export const ELTON_LABEL = "エルトン";

/** Name variants → reserved shop (not a fresh dig5). */
const KNOWN: Record<string, string> = {
  エルトン: ELTON_ID,
  elton: ELTON_ID,
};

const dig5 = (s: string) => /^\d{5}$/.test(s);
const isShop = (s: string) => dig5(s) || s === ELTON_ID;
const newId = () => String(10000 + Math.floor(Math.random() * 90000));
const norm = (s: string) => s.trim().toLowerCase();
/** Exact or LINE-suffix display → reserved shop (エルトンElton → elton). */
const knownId = (n: string) => {
  const k = norm(n);
  return k
    ? (Object.entries(KNOWN).find(([l]) => { const x = norm(l); return k === x || k.startsWith(x); }) || [])[1] || ""
    : "";
};

const readMap = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(MAP_KEY) || "{}") as Record<string, string>; }
  catch { return {}; }
};

const clearNames = () => { for (const k of NAME_KEYS) localStorage.removeItem(k); };

/** Reclaim id↔names so shops aren’t orphaned across soft keys. */
let ready = false;
const hydrate = () => {
  if (ready || typeof window === "undefined") return;
  ready = true;
  let j = stored(JIMOTY_KEY), l = stored(LINE_KEY), f = stored(FB_KEY), c = stored(CL_KEY), o = stored(OTHER_KEY), id = stored(ID_KEY);
  const map = readMap();
  if (!j && !l && !f && !c && !o && isShop(id)) {
    j = id === ELTON_ID ? ELTON_LABEL : (Object.entries(map).find(([, v]) => v === id)?.[0] || "");
    if (j) localStorage.setItem(JIMOTY_KEY, j);
  }
  const name = j || l || f || c || o;
  if (name && !isShop(id)) {
    id = knownId(j) || knownId(l) || knownId(f) || knownId(c) || knownId(o)
      || (j && map[norm(j)]) || (l && map[norm(l)]) || (f && map[norm(f)]) || (c && map[norm(c)]) || (o && map[norm(o)]) || "";
  }
  if (!name || !isShop(id)) return;
  for (const n of [j, l, f, c, o]) if (n) map[norm(n)] = id;
  localStorage.setItem(MAP_KEY, JSON.stringify(map));
  localStorage.setItem(ID_KEY, id);
};

const stored = (k: string) => (localStorage.getItem(k) || "").trim();
/** Display identity: Jimoty → LINE → Facebook → email (legacy Craigslist key) → その他. */
export const getName = () =>
  typeof window === "undefined" ? "" : (hydrate(), stored(JIMOTY_KEY) || stored(LINE_KEY) || stored(FB_KEY) || stored(CL_KEY) || stored(OTHER_KEY));
export const getJimotyName = () =>
  typeof window === "undefined" ? "" : (hydrate(), stored(JIMOTY_KEY));
export const getLineName = () =>
  typeof window === "undefined" ? "" : (hydrate(), stored(LINE_KEY));
export const getFacebookName = () =>
  typeof window === "undefined" ? "" : (hydrate(), stored(FB_KEY));
export const getEmailName = () =>
  typeof window === "undefined" ? "" : (hydrate(), stored(CL_KEY));
/** @deprecated alias of getEmailName (legacy localStorage key). */
export const getCraigslistName = getEmailName;
export const getOtherName = () =>
  typeof window === "undefined" ? "" : (hydrate(), stored(OTHER_KEY));
export const getId = () =>
  typeof window === "undefined" ? "" : (hydrate(), stored(ID_KEY));
export const adminPath = (id: string) => `/s/${id}/admin`;
export const notifyAuth = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event(AUTH_EVT)); };
/** For useSyncExternalStore — identity known on first client paint (no useEffect flash). */
export const subscribeAuth = (cb: () => void) => {
  window.addEventListener(AUTH_EVT, cb);
  return () => window.removeEventListener(AUTH_EVT, cb);
};

/** Guest shop id so admin UI works before soft-save. */
export const ensureShopId = () => {
  if (typeof window === "undefined") return "";
  let id = getId();
  if (isShop(id)) return id;
  id = newId();
  localStorage.setItem(ID_KEY, id);
  notifyAuth();
  return id;
};

const readUidMap = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(UID_MAP) || "{}") as Record<string, string>; }
  catch { return {}; }
};

/** LINE uid already bound to this shop (empty = soft-only / unbound). */
const uidBoundTo = (id: string) => {
  const u = Object.entries(readUidMap()).find(([, v]) => v === id)?.[0] || "";
  return u;
};

export type SoftName = "jimoty" | "line" | "facebook" | "email" | "other";

/** Soft login: platform nickname(s) → one account. Empty all clears soft names.
 *  null = account is LINE-secured; soft bypass denied (use OAuth). */
export const softLogin = (names: Partial<Record<SoftName, string>>): string | null => {
  if (typeof window === "undefined") return "";
  const j = (names.jimoty || "").trim(), l = (names.line || "").trim(), f = (names.facebook || "").trim();
  const e = (names.email || "").trim(), o = (names.other || "").trim();
  if (!j && !l && !f && !e && !o) { clearNames(); notifyAuth(); return getId(); }
  const map = readMap();
  const cur = getId();
  let id = knownId(j) || knownId(l) || knownId(f) || knownId(e) || knownId(o)
    || (j && map[norm(j)]) || (l && map[norm(l)]) || (f && map[norm(f)]) || (e && map[norm(e)]) || (o && map[norm(o)]) || "";
  if (!isShop(id) && isShop(cur)) id = cur;
  if (isShop(id)) {
    const bound = uidBoundTo(id);
    if (bound && stored(UID_KEY) !== bound) return null;
  }
  if (j) localStorage.setItem(JIMOTY_KEY, j);
  if (l) localStorage.setItem(LINE_KEY, l);
  if (f) localStorage.setItem(FB_KEY, f);
  if (e) localStorage.setItem(CL_KEY, e);
  if (o) localStorage.setItem(OTHER_KEY, o);
  if (isShop(id)) {
    for (const n of [j, l, f, e, o]) if (n) map[norm(n)] = id;
    localStorage.setItem(MAP_KEY, JSON.stringify(map));
    localStorage.setItem(ID_KEY, id);
  }
  notifyAuth();
  return id;
};

/** Single-name soft bind (checkout / legacy). craigslist aliases email. */
export const openShop = (n: string, kind: SoftName | "craigslist" = "line") => {
  const k: SoftName = kind === "craigslist" ? "email" : kind;
  return softLogin({ [k]: n }) ?? "";
};

/** Hard LINE OAuth uid (empty = soft-only / logged out). */
export const getLineUid = () =>
  typeof window === "undefined" ? "" : (hydrate(), stored(UID_KEY));

/** Firestore shop stamped with this LINE uid (shops.*.ownerLineUid). "error" ≠ "none". */
async function shopByOwnerLineUid(uid: string): Promise<{ id: string; ok: boolean }> {
  if (!uid) return { id: "", ok: true };
  try {
    const { getDb } = await import("./fb");
    const { collection, getDocs, limit, query, where } = await import("firebase/firestore");
    const snap = await getDocs(
      query(collection(getDb(), "shops"), where("ownerLineUid", "==", uid), limit(5)),
    );
    const ids = snap.docs.map((d) => d.id).filter(isShop);
    return { id: ids.includes(ELTON_ID) ? ELTON_ID : ids.sort()[0] || "", ok: true };
  } catch { return { id: "", ok: false }; }
}

/**
 * Bind LINE OAuth → shop. An existing LINE identity always lands on the shop it owns
 * (`owned`: Firestore ownerLineUid stamp, resolved server-side and/or in the browser),
 * overriding any stale local pointer. Otherwise: this device's uid→shop map, the current
 * shop, the pre-login hint, a reserved name. A brand-new shop is minted only when we
 * *know* the LINE uid owns nothing (`lookupOk`); if the ownership lookup failed we leave
 * the pointer alone so a flaky lookup can never create a duplicate account.
 */
export const bindLineUser = (
  uid: string, displayName: string, shopHint = "", owned = "", lookupOk = true,
) => {
  if (typeof window === "undefined" || !uid.trim()) return "";
  const umap = readUidMap();
  const map = readMap();
  const cur = getId();
  const hint = isShop(shopHint) ? shopHint : "";
  const own = isShop(owned) ? owned : "";
  const name = displayName.trim();
  let id = own || (isShop(umap[uid]) ? umap[uid] : "") || (isShop(cur) ? cur : "")
    || hint || knownId(name) || "";
  localStorage.setItem(UID_KEY, uid);
  if (!isShop(id)) {
    if (!lookupOk) {
      // Unknown ownership: sign in (uid + name) but do not mint a shop.
      if (name) localStorage.setItem(LINE_KEY, name);
      notifyAuth();
      return "";
    }
    id = ensureShopId();
  }
  if (name) {
    map[norm(name)] = id;
    localStorage.setItem(MAP_KEY, JSON.stringify(map));
    localStorage.setItem(LINE_KEY, name);
  }
  localStorage.setItem(ID_KEY, id);
  for (const [k, v] of Object.entries(umap)) if (v === id && k !== uid) delete umap[k];
  umap[uid] = id;
  localStorage.setItem(UID_MAP, JSON.stringify(umap));
  notifyAuth();
  return id;
};

/** Soft-upgrade from hard LINE cookie (any load; also after ?line_ok=1). */
export const applyLineSession = async () => {
  if (typeof window === "undefined") return null;
  const res = await fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) return null;
  const body = await res.json() as {
    ok?: boolean; uid?: string; name?: string; shop?: string; owned?: boolean; lookup?: string;
  };
  if (!body.ok || !body.uid || !body.name) return null;
  const srv = body.owned ? body.shop || "" : "";
  // Server says "none"/"found" definitively; only ask the browser SDK when the server lookup failed.
  const cli = srv || body.lookup !== "error" ? { id: "", ok: true } : await shopByOwnerLineUid(body.uid);
  const known = srv || cli.id;
  const lookupOk = !!known || (body.lookup !== "error" || cli.ok);
  const id = bindLineUser(body.uid, body.name, body.owned ? "" : body.shop || "", known, lookupOk);
  return { ...body, shop: id };
};

/** Clear soft names + shop pointer + optional LINE session (map/known reclaim on next sign-in). */
export async function logout() {
  if (typeof window === "undefined") return;
  clearNames(); localStorage.removeItem(UID_KEY); localStorage.removeItem(ID_KEY); notifyAuth();
  try { await fetch("/api/auth/session", { method: "DELETE" }); } catch { /* offline */ }
}
export type BuyRow = {
  code: string; shop: string; day: string; slot: string; items: string[]; at: string;
  id?: string; status?: "requested" | "booked" | "picked_up" | "cancelled";
};
const BUY_KEY = "ss-buys";
export const listBuys = (): BuyRow[] => {
  if (typeof window === "undefined") return [];
  try { return (JSON.parse(localStorage.getItem(BUY_KEY) || "[]") as BuyRow[]).slice(0, 40); }
  catch { return []; }
};
export const pushBuy = (row: Omit<BuyRow, "at">) => {
  if (typeof window === "undefined") return;
  localStorage.setItem(BUY_KEY, JSON.stringify([{ ...row, at: new Date().toISOString() }, ...listBuys()].slice(0, 40)));
  notifyAuth();
};

/** Point soft/LINE identity at this shop (claim from preview link). */
export const adoptShop = (id: string) => {
  if (typeof window === "undefined" || !isShop(id)) return;
  const map = readMap();
  const j = stored(JIMOTY_KEY), l = stored(LINE_KEY), f = stored(FB_KEY);
  for (const n of [j, l, f]) if (n) map[norm(n)] = id;
  localStorage.setItem(MAP_KEY, JSON.stringify(map));
  localStorage.setItem(ID_KEY, id);
  const uid = stored(UID_KEY);
  if (uid) {
    const umap = readUidMap();
    for (const [k, v] of Object.entries(umap)) if (v === id && k !== uid) delete umap[k];
    umap[uid] = id;
    localStorage.setItem(UID_MAP, JSON.stringify(umap));
  }
  notifyAuth();
};

/** Drop a shop from local map/pointer (投稿一覧). Does not touch Firestore. */
export const forgetShop = (id: string) => {
  if (typeof window === "undefined" || !isShop(id) || id === ELTON_ID) return;
  const map = readMap();
  for (const [k, v] of Object.entries(map)) if (v === id) delete map[k];
  localStorage.setItem(MAP_KEY, JSON.stringify(map));
  const umap = readUidMap();
  for (const [k, v] of Object.entries(umap)) if (v === id) delete umap[k];
  localStorage.setItem(UID_MAP, JSON.stringify(umap));
  if (stored(ID_KEY) === id) localStorage.removeItem(ID_KEY);
  notifyAuth();
};
