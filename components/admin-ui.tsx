"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as PtrEv } from "react";
import { useRouter } from "next/navigation";
import { DateField, Icon, IconBtn } from "@/components/icons";
import { Money } from "@/components/money";
import { isPriceDraft, money } from "@/lib/money";
import { byPrice, hiddenHintKey, Listings, ListingTools, PlatformSeg, Seg, useDense, usePriceDir, useShowReserved, useShowSold, visibleItems, type PhotoItem } from "@/components/photo-listing";
import { CalSync } from "@/components/cal-sync";
import SquareCam from "@/components/square-cam";
import { PhotoLightbox } from "@/components/photo-lightbox";
import { Snack, useBodyScrollLock, useMaskDismiss, useSnack } from "@/components/snack";
import { TimePicker } from "@/components/time-picker";
import { uploadMux, useMuxUpload } from "@/components/mux-upload";
import { compressImage, ensureImageFile, isImageFile } from "@/lib/compress";
import { dayLbl, tokyoYmd } from "@/lib/days";
import { DECLINE_PRESETS, DEF_LEAD, DEF_OFF, PICKUP_SLOTS } from "@/lib/sale";
import { ClaimAddItems } from "@/components/claim-add-items";
import { LoginMenu } from "@/components/soft-login";
import { CLAIM_KEY } from "@/components/line-oauth";
import { adminAct, calendarLink, claimShop, listenShop } from "@/lib/live";
import { notifyLine } from "@/lib/notify";
import { t, useLang } from "@/lib/lang";
import { sellerField, platformLabel } from "@/lib/platforms";
import {
  adoptShop, forgetShop, getLineUid, getName, openShop, subscribeAuth,
} from "@/lib/shop";
import {
  ELTON_SHOP, cartTotal, claimRowThumbs, claimSoon, groupClaimsByDay, itemFlags, pickupDays, priceOf, shopItemOff, shopPublished, shopSlots, slotTime, slotsOverlap, uid,
  wardAddress as kuFull, wardStem as kuStem,
  type Store,
} from "@/lib/store";
import { SITE_URL } from "@/lib/site";
import { posterModel } from "@/lib/poster";
import { PosterSheet } from "@/components/poster-sheet";
import { RecapSheet } from "@/components/recap/recap-sheet";
import { planPromotion, waitersFromCancelled, type Waiter } from "@/lib/waitlist";

type Item = PhotoItem & { claimId?: string | null; note?: string; paused?: boolean; availableAfter?: string; jimoty?: boolean };
type Claim = {
  id: string; code: string; day: string; slot?: string; contact?: string; contactMethod?: string;
  buyerNote?: string;
  itemIds: string[]; status: string; spotName?: string; spotMapsUrl?: string;
  lineUid?: string;
  waiters?: Waiter[];
};
type AdminState = {
  address: string; bio?: string; jimotyUrl?: string; muxPlaybackId?: string; facebookUrl?: string;
  lineInviteUrl?: string; phone?: string; craigslist?: string; otherUrl?: string; slots?: string[];
  pickupFrom?: string; pickupTo?: string; moveOut?: string; leadDays?: number;
  itemOff?: number; published?: boolean; ownerUid?: string; ownerLineUid?: string;
  items: Item[]; claims: Claim[];
};
type Props = { shop: string; name: string };
type ContactMode = "email" | "facebook" | "line" | "jimoty" | "phone" | "other";
const itemLabel = (it?: Item | null) => it?.name?.trim() || "無題";
const isRemote = (u: string) => /^https?:\/\//i.test(u);
type PicStatus = "uploading" | "error";
/** Retry network errors, timeouts, 429 and 5xx (not other 4xx) with 0.8s / 1.6s backoff. */
async function retry<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      const s = (e as { status?: number }).status;
      if (i >= 2 || (s && s < 500 && s !== 429)) throw e;
      await new Promise((r) => setTimeout(r, 800 * 2 ** i));
    }
  }
}

/** In-flight uploads only — listing rows come from onSnapshot. */
type PicJob = { file: File; itemId: string; busy?: boolean };
function claimItems(c: Claim, all: Item[]) {
  return c.itemIds
    .map((id) => all.find((i) => i.id === id) || { id, name: "無題", price: null as number | null })
    .sort(byPrice("desc"));
}
const claimWho = (c: Claim) => (c.contact && c.contact !== "LINE" && c.contact !== "ジモティー" ? c.contact : "");
function ClaimRow({ c, items, onOpen }: { c: Claim; items: Item[]; onOpen: (id: string) => void }) {
  const its = claimItems(c, items);
  const { shown, more } = claimRowThumbs(its);
  const done = c.status === "picked_up";
  return (
    <li>
      <button type="button" className={`tl-r pickup${done ? " done" : c.status === "requested" ? " req" : ""}`} onClick={() => onOpen(c.id)}>
        <span className="tl-slot">
          <span className="tl-time">{slotTime(c.slot) || "—"}</span>
          {done ? <span className="tl-st">引取済</span> : null}
        </span>
        <span className="tl-goods">
          {shown.map((t) => t.src
            ? <img key={t.id} src={t.src} alt="" />
            : <span key={t.id} className="tl-ph" aria-hidden="true">{t.initial}</span>)}
          {more > 0 ? <span className="tl-more" aria-label={`他${more}点`}>+{more}</span> : null}
          <span className="tl-sum">{claimWho(c)}</span>
          {c.status === "requested" ? <span className="tl-soon tl-req" /> : null}
        </span>
      </button>
    </li>
  );
}

/** Muse AI seed — Sayonara listings, copy-paste ready for several sites. */
function musePrompt(shop: string, bio: string, items: { name?: string; price?: number | null }[]) {
  const invite = `${SITE_URL}/s/${shop}`;
  const list = items.slice(0, 40).map((it) =>
    `- ${(it.name || "").trim() || "無題"}${it.price != null ? ` ${money(it.price)}` : ""}`).join("\n");
  const memo = bio.trim()
    ? `${bio.trim()}\n\nまとめて予約・受け渡し → ${invite}`
    : `まとめて予約・受け渡しは Sayonara → ${invite}`;
  return `Sayonaraの出品を、ジモティー・Facebookマーケットプレイス・Craigslist・Karrotなど複数のサイト向けに整えて（各サイト向け・コピペ用）。ジモティーは外部リンク禁止なので、ショップURLはプロフィールに書き、出品文には「プロフィールにお知らせあり」と添えて数点だけに。ほかのサイトはリンクを載せてよい。約24時間ごとにSayonaraを見なおして同期して：\n\n【招待】\n${memo}\n\n【出品一覧】\n${list || "（なし）"}\n`;
}

type ImportSrc = "jimoty" | "facebook" | "other";
const IMPORT_OPTS: [string, string][] = [["jimoty", "ジモティー"], ["facebook", "Facebook"], ["other", "その他"]];
/** Muse/Grok seeds — FB Marketplace / generic → Sayonara (no scrape API). */
const IMPORT_PROMPTS = {
  facebook: (url: string) =>
    `Import a seller into Sayonara on beta.sayonara.tokyo (beta only, never production) from this Facebook post: ${url}

1. Read the post and the seller's Marketplace listings. Skip items that are reserved or sold. If the same item appears in more than one place, the newest post's price wins.
2. Set up an unclaimed shop for the seller.
3. Shop settings:
   - Shop memo: write concise Japanese from the post covering why they're selling, the pickup area or nearest station, pickup only or delivery, whether furniture can be disassembled and whether prices are negotiable.
   - Ward (区): the ward of their pickup area.
   - Facebook URL: the post URL above, not their profile.
4. For each item:
   - Name in short Japanese.
   - Description: copy the seller's description faithfully.
   - If it's only available from a certain date, fill the available-from field instead of writing the date in the description.
5. Photos: use the highest-resolution version available, and prefer an item's own photo over a collage. For each item, make one plain square crop centered on the item, cut from the seller's photo with no padding, blur, borders or enhancing. If the photo is a collage or price sheet, crop only that item's photo out of it. Upload the main photo first. Keep it quick and simple.
6. Don't invent a contact the seller didn't post. If publishing is blocked, leave the shop unpublished and tell me.
7. Send me the shop URL, a screenshot, and any items with a missing price, photo or detail.`,
  other: `Sayonara Salesに出品を取り込む。\nこれから渡す元データ（他サイト・メモ・スクショ説明など）からショップメモと出品一覧（品名・価格円・説明）を抽出し、コピペ用の日本語リストで返して。Muse AI か Grok Bot 向け。`,
};

export default function ShopAdminView({ shop, name }: Props) {
  const router = useRouter();
  const [data, setData] = useState<AdminState | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [listBusy, setListBusy] = useState(false);
  const [picBusy, setPicBusy] = useState<Record<string, PicStatus>>({});
  const picJobs = useRef<Record<string, PicJob>>({});
  /** Blob previews by real item id (not listing SOT). */
  const [localPics, setLocalPics] = useState<Record<string, string[]>>({});
  const [deleting, setDeleting] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editAfter, setEditAfter] = useState("");
  const [itemMenu, setItemMenu] = useState(false);
  const [viewPic, setViewPic] = useState<string | null>(null);
  const [claimId, setClaimId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  /** Claim sheet subpane: polite decline presets or 日程変更 stub. */
  const [pane, setPane] = useState<null | "decline" | "resched">(null);
  const [rsDay, setRsDay] = useState("");
  const [rsSlot, setRsSlot] = useState<string | null>(null);
  const [rsOk, setRsOk] = useState(false);
  /** Checked line-items that stay on the 依頼; unchecked leave + become available. */
  const [keep, setKeep] = useState<string[]>([]);
  const [showDone, setShowDone] = useState(false);
  const softName = useSyncExternalStore(subscribeAuth, getName, () => "");
  const lineUid = useSyncExternalStore(subscribeAuth, getLineUid, () => "");
  const logged = !!(softName || lineUid);
  const lang = useLang();
  const [ownOpen, setOwnOpen] = useState(false);
  const [tipsCopied, setTipsCopied] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const [ownBusy, setOwnBusy] = useState(false);
  const [camOpen, setCamOpen] = useState(false);
  const [camItemId, setCamItemId] = useState<string | null>(null);
  const [bio, setBio] = useState("");
  const [jimoty, setJimoty] = useState("");
  const mux = useMuxUpload();
  const muxBusy = mux.shop === shop && !mux.err;
  const [facebook, setFacebook] = useState("");
  const [lineInvite, setLineInvite] = useState("");
  const [phone, setPhone] = useState("");
  const [craigslist, setCraigslist] = useState("");
  const [other, setOther] = useState("");
  const [contactMode, setContactMode] = useState<ContactMode>("email");
  const contactByMode = { email: craigslist, facebook, line: lineInvite, jimoty, phone, other };
  const setContactByMode = {
    email: setCraigslist, facebook: setFacebook, line: setLineInvite, jimoty: setJimoty, phone: setPhone, other: setOther,
  };
  const [slots, setSlots] = useState<string[]>([...PICKUP_SLOTS]);
  const [slotOpen, setSlotOpen] = useState(false);
  const [pickupTo, setPickupTo] = useState("");
  const [leadDays, setLeadDays] = useState(DEF_LEAD);
  const [itemOff, setItemOff] = useState(DEF_OFF);
  const [listOpen, setListOpen] = useState(false);
  const [listDraft, setListDraft] = useState("");
  const [jmDraft, setJmDraft] = useState("");
  const [jmBusy, setJmBusy] = useState(false);
  /** Empty-shop create: one-click import vs full manual forms. */
  const [setup, setSetup] = useState<"one" | "manual">("one");
  const [importSrc, setImportSrc] = useState<ImportSrc>("jimoty");
  type JmPrev = { id: string; name: string; url: string; samples: { name: string; price: number; photo?: string; url?: string }[] };
  const [jmPrev, setJmPrev] = useState<JmPrev | null>(null);
  const [jmCands, setJmCands] = useState<JmPrev[]>([]);
  const [jmWipeBusy, setJmWipeBusy] = useState(false);
  const [jmMore, setJmMore] = useState(false);
  const [wipeTyped, setWipeTyped] = useState<string | null>(null);
  const [delShopBusy, setDelShopBusy] = useState(false);
  const listRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<{ from: number; over: number; x: number; y: number; moved: boolean } | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [pub, setPub] = useState<"off" | "on">("off");
  const { snack, show } = useSnack();
  const [addrDraft, setAddrDraft] = useState("");
  const addrDraftRef = useRef("");
  const addrTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const addrSaved = useRef("");
  const addrDirty = useRef(false);
  const addrReq = useRef(0);
  const editTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editIdRef = useRef<string | null>(null);
  const editDraftRef = useRef({ name: "", price: "", note: "", after: "" });
  const editSavedRef = useRef<{ id: string; name: string; price: number | null; note: string; after: string } | null>(null);
  const editReq = useRef(0);
  const [priceDir, setPriceDir] = usePriceDir();
  const [dense, setDense] = useDense();
  const [showSold, setShowSold] = useShowSold();
  const [showReserved, setShowReserved] = useShowReserved();

  const applySnap = useCallback((body: Store) => {
    setErr(null);
    setData(body as AdminState);
    addrSaved.current = body.address || "";
    if (!addrDirty.current) {
      const stem = kuStem(body.address || "");
      addrDraftRef.current = stem;
      setAddrDraft(stem);
    }
    // Shop doc only — never ss-profile / soft-login / prior-shop bleed (SS-423).
    const bioVal = body.bio || "";
    setBio(bioVal);
    const j = body.jimotyUrl || "";
    const l = body.lineInviteUrl || "", p = body.phone || "";
    const f = body.facebookUrl || "", cl = body.craigslist || "", o = body.otherUrl || "";
    setJimoty(j); setLineInvite(l); setPhone(p); setFacebook(f); setCraigslist(cl); setOther(o);
    setContactMode(
      (cl.trim() && "email") || (f.trim() && "facebook") || (l.trim() && "line")
        || (p.trim() && "phone") || (o.trim() && "other") || "email",
    );
    setSlots(shopSlots(body));
    setPickupTo(body.pickupTo || body.moveOut || "");
    setLeadDays(body.leadDays ?? DEF_LEAD);
    setItemOff(shopItemOff(body));
    if (shopPublished(shop, body)) setPub("on");
  }, [shop]);

  useEffect(() => {
    const unsub = listenShop(shop, applySnap, (e) => {
      setErr(e.message || "読み込みに失敗しました");
      show(e.message || "読み込みに失敗しました", "err");
    }, { seed: true });
    return unsub;
  }, [shop, applySnap, show]);

  useEffect(() => {
    try { if (!sessionStorage.getItem("ss-cal-lag-pend")) return; sessionStorage.removeItem("ss-cal-lag-pend"); } catch { return; }
    noteCalLag();
  }, []);
  useEffect(() => () => {
    if (addrTimer.current) clearTimeout(addrTimer.current);
    if (editTimer.current) { clearTimeout(editTimer.current); editTimer.current = null; }
  }, []);

  /** Unclaimed dig5 — claim banner on admin only (buyer `/s/{id}` is a normal shop). */
  const unbound = shop !== ELTON_SHOP && !!data && !data.ownerUid;
  async function doClaim() {
    setOwnBusy(true); setErr(null);
    try {
      const r = await claimShop(shop);
      if (r === "taken" || r === "other") {
        const msg = t(r === "taken" ? "claim.taken" : "claim.other", lang);
        setErr(msg); show(msg, "err");
      } else {
        adoptShop(shop);
        setOwnOpen(false);
        setData((d) => d && { ...d, ownerUid: "me" });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "クレームに失敗しました";
      setErr(msg); show(msg, "err");
    } finally { setOwnBusy(false); }
  }
  /** After claim-banner LINE OAuth — adopt + claim once. */
  useEffect(() => {
    let raw = "";
    try { raw = sessionStorage.getItem(CLAIM_KEY) || ""; } catch { return; }
    if (raw !== shop) return;
    if (!logged) return;
    try { sessionStorage.removeItem(CLAIM_KEY); } catch { /* ignore */ }
    void doClaim();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop, logged]);

  const items = useMemo(
    () => [...(data?.items || [])].sort(byPrice(priceDir)),
    [data?.items, priceDir],
  );
  const flagged = useMemo(
    () => !data ? [] : items.map((it) => ({ ...it, ...itemFlags(data as Store, it) })),
    [data, items],
  );
  const listItems = !data ? items : visibleItems(flagged, showSold, showReserved);
  const hiddenHint = data && items.length > 0 && listItems.length === 0
    ? hiddenHintKey(flagged, showSold, showReserved) : null;
  const open = useMemo(() => items.find((i) => i.id === openId) || null, [items, openId]);
  const pics = useMemo(() => {
    if (!open) return [] as string[];
    const remotes = open.photos || [];
    const locals = localPics[open.id] || [];
    return locals.length ? [...remotes, ...locals.filter((u) => !remotes.includes(u))] : remotes;
  }, [open, localPics]);
  const claims = data?.claims || [];
  const claimOpen = useMemo(() => claims.find((c) => c.id === claimId) || null, [claims, claimId]);
  /** Booked waiters, or leftover back-ups on a cancelled claim if the item is free again. */
  const openWaiters = useMemo(() => {
    if (!open || !data) return [];
    const f = itemFlags(data as Store, open);
    if (f.taken) return f.waitAs;
    return waitersFromCancelled(data.claims, open.id).map((w) => w.account);
  }, [open, data]);
  /** Cancelled claims whose items are free again and still have back-ups: next in line, in order. */
  const backups = useMemo(() => {
    if (!data) return [];
    const its = new Map(data.items.map((it) => [it.id, it]));
    const st = new Map(data.claims.map((c) => [c.id, c.status]));
    return data.claims.flatMap((c) => {
      if (c.status !== "cancelled" || !c.waiters?.length) return [];
      const free = c.itemIds.filter((id) => {
        const it = its.get(id);
        if (!it || it.paused) return false;
        const hold = it.claimId ? st.get(it.claimId) : "";
        return !hold || hold === "requested" || hold === "cancelled";
      });
      const plan = planPromotion(c, free);
      return plan ? [{ c, plan, items: plan.itemIds.map((id) => its.get(id)!) }] : [];
    });
  }, [data]);
  const requests = claims.filter((c) => c.status === "requested");
  const pending = claims.filter((c) => c.status === "booked" || (showDone && c.status === "picked_up"));
  const hasDone = claims.some((c) => c.status === "picked_up");
  const claimList = useMemo(
    () => (claimOpen && data ? claimItems(claimOpen, data.items) : []),
    [claimOpen, data],
  );
  const keepDirty = !!claimOpen && (
    keep.length !== claimOpen.itemIds.length || keep.some((id) => !claimOpen.itemIds.includes(id))
  );
  const rsDays = data ? pickupDays(data as Store) : [];
  const rsOpts = rsDay && !rsDays.includes(rsDay) ? [rsDay, ...rsDays] : rsDays;
  /** Soft warning only: owner may still pick an overlapping time. */
  const rsClash = !!(claimOpen && rsDay && rsSlot && (data?.claims || []).some((c) =>
    c.id !== claimOpen.id && c.day === rsDay && (c.status === "requested" || c.status === "booked")
    && slotsOverlap(c.slot, rsSlot)));

  async function act(payload: Record<string, unknown>, okMsg?: string) {
    setErr(null);
    try {
      const body = await adminAct(shop, payload) as Record<string, unknown>;
      if (okMsg) show(okMsg, "ok");
      return body;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "失敗しました";
      setErr(msg); show(msg, "err");
      return null;
    }
  }

  async function saveAddress(raw: string) {
    const next = kuFull(raw);
    if (next === addrSaved.current) return;
    const req = ++addrReq.current;
    setErr(null);
    try {
      const body = await adminAct(shop, { action: "address", address: next }) as { address?: string };
      if (req !== addrReq.current) return;
      const saved = String(body.address ?? next);
      addrSaved.current = saved;
      if (kuFull(addrDraftRef.current) === saved) addrDirty.current = false;
      show("保存しました", "ok");
    } catch (e) {
      if (req !== addrReq.current) return;
      const msg = e instanceof Error ? e.message : "失敗しました";
      setErr(msg); show(msg, "err");
    }
  }

  function onAddressChange(value: string) {
    const stem = kuStem(value);
    addrDirty.current = true;
    addrDraftRef.current = stem;
    setAddrDraft(stem);
    if (addrTimer.current) clearTimeout(addrTimer.current);
    addrTimer.current = setTimeout(() => { void saveAddress(stem); }, 450);
  }

  async function persistProfile(nextBio = bio) {
    await act({
      action: "profile", bio: nextBio, jimotyUrl: jimoty,
      facebookUrl: facebook, lineInviteUrl: lineInvite, phone, craigslist, otherUrl: other,
    });
  }


  function openDetail(item: Item) {
    setItemMenu(false);
    setViewPic(null);
    if (editTimer.current) { clearTimeout(editTimer.current); editTimer.current = null; }
    if (editIdRef.current && editIdRef.current !== item.id) void flushEdit();
    const snap = { id: item.id, name: item.name, price: item.price, note: item.note || "", after: item.availableAfter || "" };
    const priceStr = snap.price == null ? "" : String(snap.price);
    editIdRef.current = item.id;
    editSavedRef.current = snap;
    editDraftRef.current = { name: snap.name, price: priceStr, note: snap.note, after: snap.after };
    setOpenId(item.id);
    setEditName(snap.name);
    setEditPrice(priceStr);
    setEditNote(snap.note);
    setEditAfter(snap.after);
  }

  function scheduleEdit() {
    if (editTimer.current) clearTimeout(editTimer.current);
    editTimer.current = setTimeout(() => { void flushEdit(); }, 450);
  }

  function patchEdit<K extends keyof typeof editDraftRef.current>(key: K, value: (typeof editDraftRef.current)[K]) {
    editDraftRef.current = { ...editDraftRef.current, [key]: value };
    if (key === "name") setEditName(value as string);
    else if (key === "price") setEditPrice(value as string);
    else if (key === "after") setEditAfter(value as string);
    else setEditNote(value as string);
    scheduleEdit();
  }

  async function flushEdit() {
    if (editTimer.current) { clearTimeout(editTimer.current); editTimer.current = null; }
    const id = editIdRef.current;
    const draft = editDraftRef.current;
    const saved = editSavedRef.current;
    if (!id || !saved || saved.id !== id) return;
    const price = priceOf(draft.price);
    const note = draft.note.trim();
    const after = draft.after.trim();
    const payload: Record<string, unknown> = { action: "edit", id };
    let changed = false;
    if (draft.name !== saved.name) { payload.name = draft.name; changed = true; }
    if (price !== saved.price) { payload.price = price; changed = true; }
    if (note !== saved.note) { payload.note = note; changed = true; }
    if (after !== saved.after) { payload.availableAfter = after || null; changed = true; }
    if (!changed) return;
    const prev = saved;
    const req = ++editReq.current;
    const ok = await act(payload);
    if (!ok || req !== editReq.current) return;
    editSavedRef.current = { id, name: draft.name, price, note, after };
    show("保存しました", "ok", { label: "元に戻す", onClick: () => { void undoEdit(prev); } });
  }

  async function undoEdit(prev: { id: string; name: string; price: number | null; note: string; after: string }) {
    if (editTimer.current) { clearTimeout(editTimer.current); editTimer.current = null; }
    editReq.current++;
    const ok = await act({
      action: "edit", id: prev.id, name: prev.name, price: prev.price, note: prev.note,
      availableAfter: prev.after || null,
    });
    if (!ok) return;
    editSavedRef.current = prev;
    if (editIdRef.current === prev.id) {
      const priceStr = prev.price == null ? "" : String(prev.price);
      editDraftRef.current = { name: prev.name, price: priceStr, note: prev.note, after: prev.after };
      setEditName(prev.name);
      setEditPrice(priceStr);
      setEditNote(prev.note);
      setEditAfter(prev.after);
    }
    show("元に戻しました", "ok");
  }

  async function togglePause(item: Item) {
    const next = !item.paused;
    const ok = await act({ action: "edit", id: item.id, paused: next });
    if (ok) show(next ? "一時停止しました" : "再開しました", "ok");
  }

  function closeEdit() {
    setItemMenu(false);
    setViewPic(null);
    setOpenId(null);
    void flushEdit();
  }

  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || deleting === openId) return;
      e.preventDefault();
      if (viewPic) { setViewPic(null); return; }
      closeEdit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId, deleting, viewPic]);

  function setPicStatus(url: string, st: PicStatus | null) {
    setPicBusy((s) => {
      if (!st) {
        if (!(url in s)) return s;
        const next = { ...s };
        delete next[url];
        return next;
      }
      return { ...s, [url]: st };
    });
  }

  function pushLocalPic(itemId: string, url: string) {
    setLocalPics((s) => ({ ...s, [itemId]: [...(s[itemId] || []), url] }));
  }

  function dropLocalPic(itemId: string, url: string) {
    setLocalPics((s) => {
      const next = (s[itemId] || []).filter((u) => u !== url);
      if (!next.length) {
        const { [itemId]: _, ...rest } = s;
        return rest;
      }
      return { ...s, [itemId]: next };
    });
  }

  function clearItemLocals(itemId: string) {
    for (const [url, job] of Object.entries(picJobs.current)) {
      if (job.itemId !== itemId) continue;
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
      delete picJobs.current[url];
      setPicStatus(url, null);
    }
    setLocalPics((s) => {
      if (!(itemId in s)) return s;
      const { [itemId]: _, ...rest } = s;
      return rest;
    });
  }

  async function postUpload(file: File, itemId?: string) {
    const compressed = await compressImage(ensureImageFile(file));
    const fd = new FormData();
    fd.set("file", compressed);
    if (itemId) fd.set("itemId", itemId);
    const res = await fetch(`/api/admin/upload?shop=${encodeURIComponent(shop)}`, {
      method: "POST", body: fd, signal: AbortSignal.timeout(60_000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(body.error || (res.status === 413 ? "写真が大きすぎます" : "アップロードに失敗しました")), { status: res.status });
    return body as { url?: string; itemId?: string };
  }

  function clearPicLocal(local: string, itemId?: string) {
    if (itemId) dropLocalPic(itemId, local);
    URL.revokeObjectURL(local);
    delete picJobs.current[local];
    setPicStatus(local, null);
  }

  async function runPicJob(local: string) {
    const job = picJobs.current[local];
    if (!job || job.busy) return;
    job.busy = true;
    setPicStatus(local, "uploading");
    setErr(null);
    try {
      const up = await retry(() => postUpload(job.file, job.itemId));
      const remote = String(up.url || "");
      if (!remote) throw new Error("アップロードに失敗しました");
      if (!picJobs.current[local]) return;
      await retry(() => adminAct(shop, { action: "edit", id: job.itemId, appendPhoto: remote }));
      clearPicLocal(local, job.itemId);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "アップロードに失敗しました";
      setErr(msg); show(msg, "err");
      setPicStatus(local, "error");
      if (picJobs.current[local]) picJobs.current[local].busy = false;
    }
  }

  /** Previews appear at once; uploads run in order so the first shot stays the cover. */
  async function queueAppend(itemId: string, files: File[]) {
    const images = files.filter(isImageFile);
    if (!images.length) { show("画像を選択してください", "err"); return; }
    const locals = images.map((file) => {
      const local = URL.createObjectURL(file);
      picJobs.current[local] = { file, itemId };
      pushLocalPic(itemId, local);
      return local;
    });
    for (const local of locals) await runPicJob(local);
  }

  /** One empty listing per group (written first, in order); then each group uploads its photos. */
  async function addGroups(groups: { files: File[]; name: string; price: number | null }[]) {
    setErr(null);
    const todo: [string, File[]][] = [];
    for (const { files, name, price } of groups) {
      const id = uid("i");
      try {
        await adminAct(shop, { action: "add", id, name: name.trim(), price, photos: [] });
        todo.push([id, files]);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "失敗しました";
        setErr(msg); show(msg, "err");
      }
    }
    // 3 lanes: listings upload in parallel, photos within one stay in order (cover first); more chokes phones.
    await Promise.all([0, 1, 2].map(async () => { for (let g; (g = todo.shift()); ) await queueAppend(...g); }));
  }

  function retryPic(local: string) {
    if (picJobs.current[local] && !picJobs.current[local].busy) void runPicJob(local);
  }

  async function onListEnter() {
    const v = listDraft.trim();
    if (!v) {
      setListOpen(false);
      setListDraft("");
      return;
    }
    if (listBusy) return;
    setListBusy(true);
    const ok = await act({ action: "add", name: v }, "品目を追加しました");
    setListBusy(false);
    if (!ok) return;
    setListDraft("");
    requestAnimationFrame(() => listRef.current?.focus());
  }

  useEffect(() => {
    if (softName) setJmDraft((d) => d || softName);
  }, [softName]);

  async function lookupJimoty() {
    const name = jmDraft.trim() || softName.trim();
    if (!name) { show("ジモティ名を入力してください", "err"); return; }
    if (jmBusy) return;
    setJmBusy(true); setErr(null); setJmPrev(null); setJmCands([]);
    try {
      const res = await fetch(`/api/jimoty?name=${encodeURIComponent(name)}&preview=1`);
      const data = await res.json() as {
        error?: string; candidates?: JmPrev[];
        id?: string; name?: string; url?: string;
        samples?: JmPrev["samples"];
      };
      if (!res.ok) throw new Error(data.error || "失敗しました");
      if (data.candidates?.length) { setJmCands(data.candidates); return; }
      if (!data.id || !data.url) throw new Error("見つかりません");
      setJmPrev({
        id: data.id, name: data.name || name, url: data.url, samples: data.samples || [],
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "失敗しました";
      setErr(msg); show(msg, "err");
    } finally { setJmBusy(false); }
  }

  async function confirmJimoty(prev: JmPrev) {
    if (jmBusy) return;
    setJmBusy(true); setErr(null);
    try {
      const res = await fetch(`/api/jimoty?profile=${encodeURIComponent(prev.id)}`);
      const data = await res.json() as {
        error?: string; name?: string; url?: string;
        items?: { name: string; price: number; photo?: string; note?: string; spotName?: string; spotMapsUrl?: string }[];
      };
      if (!res.ok) throw new Error(data.error || "失敗しました");
      if (data.name) openShop(data.name, "jimoty");
      const url = data.url || prev.url;
      setJimoty(url);
      const ok = await act(
        { action: "import", items: data.items || [], jimotyUrl: url },
        `${data.items?.length || 0}件取り込みました`,
      );
      if (ok) { setJmDraft(data.name || prev.name); setJmPrev(null); setJmCands([]); }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "失敗しました";
      setErr(msg); show(msg, "err");
    } finally { setJmBusy(false); }
  }

  async function deleteEmptyShop() {
    if (delShopBusy || shop === ELTON_SHOP || items.length) return;
    if (!window.confirm("空のショップを削除しますか？")) return;
    setDelShopBusy(true);
    try {
      await adminAct(shop, { action: "deleteShop" });
      forgetShop(shop);
      show("ショップを削除しました", "ok");
      router.push("/");
    } catch (e) {
      show(e instanceof Error ? e.message : "削除に失敗しました", "err");
    } finally { setDelShopBusy(false); }
  }

  async function wipeJimotyImport() {
    if (wipeTyped !== "OK" || jmWipeBusy) return;
    const tagged = items.filter((i) => i.jimoty).length;
    const n = tagged || items.length;
    if (!n) { show("削除する出品がありません", "err"); return; }
    setJmWipeBusy(true); show("削除中…", "busy");
    try {
      const body = await adminAct(shop, { action: "wipeImport" }) as { count?: number };
      show(`${body.count || n}件削除しました`, "ok");
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : "失敗しました";
      setErr(errMsg); show(errMsg, "err");
    } finally { setJmWipeBusy(false); }
  }

  async function deleteItem(item: Item) {
    if (!confirm(`「${item.name || "無題"}」を削除しますか？`)) return;
    setDeleting(item.id); show("削除中…", "busy");
    clearItemLocals(item.id);
    if (openId === item.id || editIdRef.current === item.id) {
      if (editTimer.current) { clearTimeout(editTimer.current); editTimer.current = null; }
      editIdRef.current = null;
      editSavedRef.current = null;
      setOpenId(null);
    }
    try {
      await adminAct(shop, { action: "remove", id: item.id });
      show("削除しました", "ok");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "失敗しました";
      setErr(msg); show(msg, "err");
    } finally { setDeleting(null); }
  }

  async function deletePhoto(item: Item, url: string) {
    if (!confirm(`この写真を削除しますか？`)) return;
    if (url.startsWith("blob:")) {
      clearPicLocal(url, item.id);
      setViewPic((v) => (v === url ? null : v));
      show("写真を削除しました", "ok");
      return;
    }
    setViewPic((v) => (v === url ? null : v));
    try {
      await adminAct(shop, { action: "edit", id: item.id, removePhoto: url });
      show("写真を削除しました", "ok");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "失敗しました";
      setErr(msg); show(msg, "err");
    }
  }

  async function reorderPhotos(from: number, to: number) {
    if (!open || from === to || from < 0 || to < 0) return;
    const photos = [...pics];
    if (to >= photos.length) return;
    const [moved] = photos.splice(from, 1);
    photos.splice(to, 0, moved);
    const remotes = photos.filter(isRemote);
    const locals = photos.filter((u) => !isRemote(u));
    setLocalPics((s) => {
      if (!locals.length) {
        if (!(open.id in s)) return s;
        const { [open.id]: _, ...rest } = s;
        return rest;
      }
      return { ...s, [open.id]: locals };
    });
    try {
      await adminAct(shop, { action: "edit", id: open.id, photos: remotes });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "失敗しました";
      setErr(msg); show(msg, "err");
    }
  }

  function onPicPointerDown(e: PtrEv<HTMLDivElement>, i: number) {
    if (deleting) return;
    const t = e.target as HTMLElement;
    if (t.closest("button, .pic-retry")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { from: i, over: i, x: e.clientX, y: e.clientY, moved: false };
    if (pics.length > 1) { setDragFrom(i); setDragOver(i); }
  }

  function onPicPointerMove(e: PtrEv<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d || pics.length < 2) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10) return;
    d.moved = true;
    const hit = document.elementsFromPoint(e.clientX, e.clientY)
      .find((n): n is HTMLElement => n instanceof HTMLElement && n.dataset.picIdx != null);
    if (!hit) return;
    const over = Number(hit.dataset.picIdx);
    if (!Number.isNaN(over) && over !== d.over) {
      d.over = over;
      setDragOver(over);
    }
  }

  function onPicPointerUp(e: PtrEv<HTMLDivElement>) {
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    const d = dragRef.current;
    dragRef.current = null;
    setDragFrom(null);
    setDragOver(null);
    if (!d || !open) return;
    if (!d.moved) { const src = pics[d.from]; if (src) setViewPic(src); return; }
    if (d.over !== d.from) void reorderPhotos(d.from, d.over);
  }

  async function publish() {
    if (contactMode === "jimoty" || !contactByMode[contactMode].trim()) {
      const msg = contactMode === "jimoty" ? t("login.jimotyNote", lang) : `${sellerField(contactMode, lang)?.label || "連絡先"}を入力してください`;
      setErr(msg); show(msg, "err"); return;
    }
    await persistProfile();
    setPub("on");
    show("公開しました", "ok");
    void act({ action: "publish" }).then((ok) => { if (!ok) setPub("off"); });
  }

  async function saveSlots(next: string[]) {
    const body = await act({ action: "slots", slots: next }, "保存しました");
    if (body?.slots) setSlots(body.slots as string[]);
  }
  async function saveDates(to: string, lead = leadDays) {
    const body = await act({
      action: "dates", pickupFrom: tokyoYmd(), pickupTo: to, moveOut: to, leadDays: lead,
    }, "保存しました");
    if (!body) return;
    setPickupTo(String(body.pickupTo || body.moveOut || ""));
    if (body.leadDays != null) setLeadDays(Number(body.leadDays));
  }
  async function saveItemOff(n = itemOff) {
    const body = await act({ action: "itemOff", itemOff: Math.max(0, Math.floor(n) || 0) }, "保存しました");
    if (!body) return;
    setItemOff(Number(body.itemOff) || 0);
  }
  function openClaim(id: string) {
    const c = (data?.claims || []).find((x) => x.id === id);
    setPane(null); setAddOpen(false); setRsOk(false); setKeep(c ? [...c.itemIds] : []); setClaimId(id);
  }
  function closeClaim() { setPane(null); setAddOpen(false); setRsOk(false); setKeep([]); setClaimId(null); }
  function openResched(c: Claim) {
    setRsDay(c.day || rsDays[0] || "");
    setRsSlot(slotTime(c.slot) || null); setRsOk(false); setPane("resched");
  }
  function toggleKeep(id: string) {
    setKeep((k) => (k.includes(id) ? (k.length <= 1 ? k : k.filter((x) => x !== id)) : [...k, id]));
  }
  /** 品目を追加: stays open so several can be added; snapshot refreshes the list. */
  const [adding, setAdding] = useState(false);
  async function addToClaim(it: Item, opts: { force: boolean; cancelEmpty: boolean } = { force: false, cancelEmpty: false }) {
    if (!claimOpen || adding) return;
    setAdding(true);
    try {
      await adminAct(shop, { action: "addItems", id: claimOpen.id, itemIds: [it.id], ...opts });
      setKeep((k) => (k.includes(it.id) ? k : [...k, it.id]));
      show(`${itemLabel(it)}を追加しました`, "ok");
    } catch (e) {
      show(e instanceof Error ? e.message : "失敗しました", "err");
    } finally { setAdding(false); }
  }
  async function createOnClaim(draft: { name: string; price: number | null }) {
    if (!claimOpen || adding) return;
    setAdding(true);
    try {
      const created = await adminAct(shop, { action: "addNewItem", id: claimOpen.id, name: draft.name, price: draft.price }) as Item;
      setKeep((k) => (k.includes(created.id) ? k : [...k, created.id]));
      show(`${itemLabel(created)}を追加しました`, "ok");
    } catch (e) {
      show(e instanceof Error ? e.message : "失敗しました", "err");
      throw e;
    } finally { setAdding(false); }
  }
  /** Book the next back-up of a cancelled claim. The snapshot brings the new 引き取り予定 row. */
  function promote(c: Claim, winner: Waiter) {
    void adminAct(shop, { action: "promote", id: c.id }).then((r) => {
      const nc = r as Claim | undefined;
      if (winner.lineUid && nc) notifyLine(winner.lineUid, "confirm", { day: nc.day, slot: nc.slot, code: nc.code });
      show(`${winner.account}さんを繰り上げました`, "ok");
    }).catch((e) => {
      const msg = e instanceof Error ? e.message : "失敗しました";
      setErr(msg); show(msg, "err");
    });
  }
  /** Like publish / photo-delete: dismiss + snack first; local patch then snap. */
  function claimAct(payload: Record<string, unknown>, okMsg: string) {
    const id = String(payload.id || "");
    const snap = claimOpen;
    const prev = data;
    const nextIds = Array.isArray(payload.itemIds) ? payload.itemIds.map(String) : null;
    if (payload.action === "reschedule") {
      const day = String(payload.day || ""), slot = slotTime(payload.slot);
      setData((d) => d && { ...d, claims: d.claims.map((c) => (c.id === id ? { ...c, day, slot } : c)) });
    } else {
      const st = payload.action === "items" ? null
        : payload.action === "confirm" ? "booked"
          : payload.action === "picked_up" ? "picked_up" : "cancelled";
      setData((d) => d && {
        ...d,
        claims: d.claims.map((c) => (c.id !== id ? c : {
          ...c, ...(st ? { status: st } : {}), ...(nextIds ? { itemIds: nextIds } : {}),
        })),
        items: d.items.map((it) => {
          if (it.claimId !== id) return it;
          if (st === "cancelled" || (nextIds && !nextIds.includes(it.id))) return { ...it, claimId: null };
          return st === "booked" ? { ...it, claimId: id } : it;
        }),
      });
    }
    closeClaim(); show(okMsg, "ok");
    void adminAct(shop, payload).then(() => {
      if (!snap) return;
      const day = String(payload.day || snap.day || "");
      const slot = slotTime(payload.slot || snap.slot);
      const act = String(payload.action || "");
      if (snap.lineUid && act === "confirm") {
        notifyLine(snap.lineUid, "confirm", { day, slot, code: snap.code });
      } else if (snap.lineUid && act === "reschedule") {
        notifyLine(snap.lineUid, "reschedule", { day, slot });
      } else if (snap.lineUid && act === "cancel") {
        notifyLine(snap.lineUid, "decline", { reason: String(payload.reason || "") });
      }
    }).catch((e) => {
      const msg = e instanceof Error ? e.message : "失敗しました";
      setErr(msg); show(msg, "err"); if (prev) setData(prev);
    });
  }

  const busyOpen = open ? deleting === open.id : false;
  useBodyScrollLock(!!openId || !!claimId);
  const editMask = useMaskDismiss(closeEdit, busyOpen);
  const empty = !!data && !items.length;
  const forms = !empty || setup === "manual";
  const showJm = importSrc === "jimoty";
  const areaN = Math.max(2, Array.from(addrDraft || "目黒").length);
  const copyText = (t: string) => {
    void navigator.clipboard?.writeText(t).catch(() => undefined);
    const p = t.split("\n").filter((l) => l.trim()).slice(0, 3).join("\n").slice(0, 160);
    show(`コピーしました\n${p}${p.length < t.length ? "…" : ""}`, "ok");
  };

  function noteCalLag() {
    try { if (localStorage.getItem("ss-cal-lag")) return; localStorage.setItem("ss-cal-lag", "1"); } catch { return; }
    show(t("cal.lag", lang), "ok");
  }
  async function addCal() {
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    const w = ios ? null : window.open("about:blank", "_blank");
    try {
      const webcal = (await calendarLink(shop)).replace(/^https?:\/\//, "webcal://");
      // cid must be webcal (https cid fails). iPhone/iPad: webcal stays in this tab.
      if (ios) { try { sessionStorage.setItem("ss-cal-lag-pend", "1"); } catch {} location.href = webcal; }
      else if (w) { w.opener = null; w.location.href = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`; noteCalLag(); }
      else show("失敗しました", "err");
    } catch { w?.close(); show("失敗しました", "err"); }
  }

  function openPoster() {
    if (posterModel("", pickupTo, flagged, tokyoYmd(), { dense: true, prices: false }).shown.length) setPosterOpen(true);
    else show(t("poster.none", lang), "err");
  }

  return (
    <main className="buy admin">
      <header className="bar admin-bar">
        <label className="area-float" aria-label="区">
            <input value={addrDraft} disabled={!data} size={areaN}
            style={{ width: `${areaN}em` }}
            onChange={(e) => onAddressChange(e.target.value)}
            placeholder="目黒" autoComplete="address-level2" />
          <span aria-hidden="true">区</span>
        </label>
        <span className="spacer" aria-hidden="true" />
        {pub === "on" && <button type="button" className="share" aria-label="URLコピー" onClick={() => copyText(`${SITE_URL}/s/${shop}`)}>
          <span className="bar-full">URLコピー</span>
          <span className="bar-short">URL</span>
        </button>}
        {!empty && (
          <>
            <details className="tips" onToggle={(e) => { if (!(e.currentTarget as HTMLDetailsElement).open) setTipsCopied(false); }}>
              <summary className="share" aria-label={t("tips.title", lang)}>
                <span className="bar-full">{t("tips.title", lang)}</span>
                <span className="bar-short">{t("tips.titleShort", lang)}</span>
              </summary>
              <div className="menu-pop tips-pop">
                <ul>
                  <li>
                    <span>{t("tips.ai", lang)}{" "}
                      <button type="button" className="tips-copy"
                        onClick={() => { copyText(musePrompt(shop, bio, items)); setTipsCopied(true); }}>
                        {tipsCopied ? t("tips.copied", lang) : t("tips.copy", lang)}
                      </button>
                    </span>
                  </li>
                  <li>{t("tips.large", lang)}</li>
                  <li>{t("tips.spec", lang)}</li>
                </ul>
              </div>
            </details>
            <button type="button" className="share" disabled={!data} onClick={openPoster} aria-label={t("tips.poster", lang)}>
              <span className="bar-full">{t("tips.poster", lang)}</span>
              <span className="bar-short">{t("tips.posterShort", lang)}</span>
            </button>
          </>
        )}
        <button type="button" className="req"
          onClick={pub === "on" ? () => router.push(`/s/${shop}`) : publish}>
          {pub === "on" ? <><span className="bar-full">店舗を見る</span><span className="bar-short">店舗</span></> : "公開する"}
        </button>
      </header>

      {unbound && (
        <div className="claim-banner">
          <button type="button" className="note" disabled={ownBusy}
            onClick={() => { if (logged) void doClaim(); else setOwnOpen(true); }}>
            {t(ownBusy ? "claim.busy" : logged ? "claim.ask" : "claim.login", lang)}
          </button>
          {ownOpen && !logged ? <LoginMenu onClose={() => setOwnOpen(false)} onDone={() => void doClaim()}
            onNavigate={() => { try { sessionStorage.setItem(CLAIM_KEY, shop); } catch { /* ignore */ } }} /> : null}
        </div>
      )}

      {data && (
        <button type="button" className="recap-ban" onClick={() => setRecapOpen(true)}>
          {t("recap.ban", lang)}
          <small>{t("recap.banSub", lang)}</small>
        </button>
      )}

      {err && <div className="err">{err}</div>}
      {!data && !err && <p className="text-sm text-muted pad">読み込み中…</p>}

      {backups.length > 0 && (
        <section className="claims">
          <div className="claims-h">バックアップ</div>
          <ol className="timeline">
            {backups.map(({ c, plan, items: its }) => (
              <li key={c.id}>
                <div className="tl-r" style={{ cursor: "default" }}>
                  <span className="tl-when">{dayLbl(c.day)} {slotTime(c.slot) || "—"} · キャンセル済み</span>
                  <span className="tl-sum">{its.map(itemLabel).join("、")}</span>
                  <span className="tl-sum">{[plan.winner, ...plan.moved].map((w, i) => `${i + 1}.${w.account}`).join(" → ")}</span>
                  <div className="claim-acts">
                    <button type="button" onClick={() => promote(c, plan.winner)}>{plan.winner.account}さんを繰り上げ</button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {([["依頼", requests], ["引き取り予定", pending]] as const).map(([title, list]) => (list.length > 0 || title === "引き取り予定") && (
        <section key={title} className="claims">
          <div className="claims-h">{title}{title === "引き取り予定" && (
            <CalSync shop={shop} onSubscribe={() => void addCal()} show={show} />
          )}</div>
          {title === "引き取り予定" && hasDone && (
            <label className="late-check"><input type="checkbox" checked={showDone}
              onChange={(e) => setShowDone(e.target.checked)} />引取済を表示</label>
          )}
          {list.length > 0 && (
            <ol className="timeline">
              {groupClaimsByDay(list).map((g) => {
                const soon = claimSoon(g.day);
                return (
                  <li key={g.day} className="tl-group">
                    <div className="tl-day">
                      <span className="tl-day-d">{dayLbl(g.day)}{soon ? <span className="tl-soon">{soon}</span> : null}</span>
                    </div>
                    <ol>
                      {g.claims.map((c) => <ClaimRow key={c.id} c={c} items={data?.items || []} onOpen={openClaim} />)}
                    </ol>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      ))}

      {empty && (
        <div className="prof-block">
          <Seg label="設定" value={setup} onPick={(v) => setSetup(v as "one" | "manual")}
            opts={[["one", "取り込む"], ["manual", "最初から出品"]]} />
        </div>
      )}
      {empty && setup === "one" && (
        <div className="jm-hero">
          <div className="field"><span>取り込む</span>
            <Seg label="import from" value={importSrc}
              onPick={(v) => { setImportSrc(v as ImportSrc); setJmPrev(null); setJmCands([]); }}
              opts={IMPORT_OPTS} />
          </div>
          {showJm && !jmPrev && !jmCands.length && (
            <div className="jm-row">
              <input value={jmDraft} disabled={jmBusy || !data}
                placeholder="ジモティー名" aria-label="ジモティー名"
                onChange={(e) => setJmDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void lookupJimoty(); } }}
                autoComplete="nickname" />
              <button type="button" className="cta" disabled={jmBusy || !data}
                onClick={() => void lookupJimoty()}>
                {jmBusy ? "検索中…" : "ジモティーから取り込む"}
              </button>
            </div>
          )}
          {showJm && jmCands.length > 0 && (
            <div className="jm-prev">
              <p className="hint">どれですか？</p>
              {jmCands.map((c) => (
                <button key={c.id} type="button" className="jm-cand" disabled={jmBusy}
                  onClick={() => { setJmPrev(c); setJmCands([]); }}>
                  <b>{c.name}さん</b>
                  <span>{c.samples.map((s) => s.name).filter(Boolean).slice(0, 2).join(" · ") || c.url}</span>
                </button>
              ))}
              <button type="button" className="share" disabled={jmBusy}
                onClick={() => setJmCands([])}>もどる</button>
            </div>
          )}
          {showJm && jmPrev && (
            <div className="jm-prev">
              <p className="jm-who"><b>{jmPrev.name}さん</b> — 本人確認用のサンプル</p>
              <p className="hint">これは全件ではありません。確認後に受付中の出品をまとめて取り込みます。</p>
              <ul className="jm-samples">
                {jmPrev.samples.map((s) => (
                  <li key={s.url || s.name}>
                    {s.photo ? <img src={s.photo} alt="" /> : <span className="jm-ph" aria-hidden="true" />}
                    <span>{s.name}{s.price != null ? <> · <Money of={s.price} /></> : ""}</span>
                  </li>
                ))}
              </ul>
              <button type="button" className="cta" disabled={jmBusy}
                onClick={() => void confirmJimoty(jmPrev)}>
                {jmBusy ? "取込中…" : "このプロフィールで確定"}
              </button>
              <button type="button" className="share" disabled={jmBusy}
                onClick={() => setJmPrev(null)}>もどる</button>
            </div>
          )}
          {importSrc === "facebook" && (
            <>
              <input value={facebook} disabled={!data}
                placeholder="Marketplace URL" aria-label="Marketplace URL"
                onChange={(e) => setFacebook(e.target.value)}
                autoComplete="url" inputMode="url" />
              <button type="button" className="share" disabled={!facebook.trim()}
                onClick={() => copyText(IMPORT_PROMPTS.facebook(facebook.trim()))}>
                Facebook取込プロンプトをコピー
              </button>
            </>
          )}
          {importSrc === "other" && (
            <>
              <p className="hint">Muse AI か Grok Bot に貼って、続けて元データを渡して。</p>
              <button type="button" className="share" onClick={() => copyText(IMPORT_PROMPTS.other)}>
                その他取込プロンプトをコピー
              </button>
            </>
          )}
        </div>
      )}
      {forms && (
        <div className="add-dual">
          <button type="button" className="cta"
            disabled={!data || listBusy}
            onClick={() => {
              setListOpen((v) => {
                if (v) { setListDraft(""); return false; }
                setListDraft("");
                requestAnimationFrame(() => listRef.current?.focus());
                return true;
              });
            }}>リスト入力</button>
          <button type="button" className="cta"
            disabled={!data}
            onClick={() => { setCamItemId(null); setCamOpen(true); }}>
            <Icon name="camera" size={18} />写真入力
          </button>
          {listOpen && (
            <div className="list-row">
              <input ref={listRef} value={listDraft} disabled={listBusy}
                placeholder="品名" aria-label="品名"
                onChange={(e) => setListDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void onListEnter(); } }} />
              <span className="list-hint" aria-hidden="true">
                {listDraft.trim() ? "Enterで追加" : "Enterで完了"}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Empty Jimoty-import phantoms only — never 最初から出品 / local ss-profile bleed (SS-379). */}
      {empty && shop !== ELTON_SHOP && !!data?.jimotyUrl?.trim() && (
        <div className="prof-block">
          <button type="button" className="share" disabled={delShopBusy}
            onClick={() => void deleteEmptyShop()}>
            {delShopBusy ? "削除中…" : "このショップを削除"}
          </button>
        </div>
      )}

      <SquareCam open={camOpen}
        sharp={!!camItemId}
        existing={camItemId ? pics : undefined}
        onRemoveExisting={(u) => open && void deletePhoto(open, u)}
        onClose={() => { setCamOpen(false); setCamItemId(null); }}
        onDone={(groups) => (camItemId ? void queueAppend(camItemId, groups[0].files) : void addGroups(groups))} />

      {!empty && (
        <>
          <div className="admin-tools">
            <ListingTools dir={priceDir} onDir={setPriceDir} dense={dense} onDense={setDense}
              showSold={showSold} onShowSold={setShowSold}
              showReserved={showReserved} onShowReserved={setShowReserved} />
            <span className="save-more">
              <IconBtn name="more" label="その他" size={20}
                onClick={() => { setJmMore((v) => !v); setWipeTyped(null); }} />
              {jmMore && (
                <div className={`menu-pop${wipeTyped != null ? " pane" : ""}`}>
                  {wipeTyped == null ? (
                    <button type="button" className="danger" disabled={jmWipeBusy || !data}
                      onClick={() => {
                        if (!(items.some((i) => i.jimoty) || items.length)) {
                          show("削除する出品がありません", "err"); setJmMore(false); return;
                        }
                        setWipeTyped("");
                      }}>
                      取り込んだ出品を削除
                    </button>
                  ) : (
                    <>
                      <p className="hint">{items.filter((i) => i.jimoty).length
                        ? `取り込み分 ${items.filter((i) => i.jimoty).length}件（手入力は残る）。OK と入力`
                        : `全出品 ${items.length}件。OK と入力`}</p>
                      <input value={wipeTyped} placeholder="OK" aria-label="OK と入力" autoFocus
                        onChange={(e) => setWipeTyped(e.target.value)} />
                      <button type="button" className="danger"
                        disabled={wipeTyped !== "OK" || jmWipeBusy}
                        onClick={() => { void wipeJimotyImport(); setJmMore(false); setWipeTyped(null); }}>
                        {jmWipeBusy ? "削除中…" : "削除する"}
                      </button>
                    </>
                  )}
                </div>
              )}
            </span>
          </div>
          {hiddenHint && (
            <p className="list-hidden-hint">{t(hiddenHint, lang)}</p>
          )}
          <Listings items={listItems} dense={dense} onSelect={openDetail}
            disabledFor={(it) => deleting === it.id}
            classNameFor={(it) => {
              const f = data ? itemFlags(data as Store, it) : null;
              return `${deleting === it.id || it.paused ? "dim" : ""}${f?.sold ? " sold" : f?.taken ? " booked" : ""}`.trim();
            }} />
        </>
      )}

      {forms && (
        <section className="prof-block">
          <label className="float"><span>ショップメモ</span>
            <textarea className="grow" value={bio} rows={1}
              onChange={(e) => setBio(e.target.value)}
              onBlur={() => void persistProfile()}
              placeholder="動作確認・値引き・引越し・車・まとめ買い優先など" /></label>
          <PlatformSeg lang={lang} label="買い手連絡" value={contactMode}
            onPick={(v) => setContactMode(v as ContactMode)} />
          {contactMode === "jimoty" ? <p className="hint">{t("login.jimotyNote", lang)}</p> : (() => {
            const f = sellerField(contactMode, lang);
            return f ? (
          <label className="float"><span>{f.label}</span>
            <input
              type={f.type}
              value={contactByMode[contactMode]}
              onChange={(e) => setContactByMode[contactMode](e.target.value)}
              onBlur={() => void persistProfile()}
              placeholder={f.placeholder}
              inputMode={f.inputMode}
              autoComplete={f.autoComplete} /></label>
            ) : null;
          })()}
        </section>
      )}

      {forms && (
      <section className="prof-block">
        <div className="slot-add">
          <DateField label="退去日" value={pickupTo} onChange={(v) => { setPickupTo(v); void saveDates(v); }} />
          <label className="float lead"><span>1点割引</span>
            <span className="lead-row">
              <input type="number" min={0} step={50} inputMode="numeric"
                aria-label="追加1点あたりの割引円（0でオフ）" value={itemOff}
                onChange={(e) => setItemOff(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                onBlur={() => void saveItemOff()} />
              <span aria-hidden="true">円</span>
            </span>
          </label>
          <label className="float lead"><span>最短予約</span>
            <span className="lead-row">
              <select aria-label="最短予約（日前）" value={leadDays}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setLeadDays(n);
                  void saveDates(pickupTo, n);
                }}>
                {Array.from({ length: 15 }, (_, i) => <option key={i} value={i}>{i}</option>)}
              </select>
              <span aria-hidden="true">日前</span>
            </span>
          </label>
        </div>
        <p className="hint">まとめ買いほどお得：2点目から1点あたり円を現金合計から引きます（0でオフ）</p>
        <div className="slot-edit" role="list" aria-label="受取時間">
          {slots.map((s) => (
            <button key={s} type="button" className="slot" role="listitem"
              aria-label={`${s}を削除`}
              onClick={() => {
                if (slots.length <= 1) { show("時間帯は1つ以上必要です", "err"); return; }
                void saveSlots(slots.filter((x) => x !== s));
              }}>{s} ×</button>
          ))}
          <button type="button" className="slot" onClick={() => setSlotOpen(true)}>時間を追加</button>
        </div>
        <TimePicker open={slotOpen} value="11:00" onClose={() => setSlotOpen(false)}
          onPick={(t) => {
            if (slots.includes(t)) { show("すでにあります", "err"); return; }
            void saveSlots([...slots, t].sort());
            setSlotOpen(false);
          }} />
        <label className="float"><span>内見動画 任意 · 30秒まで</span>
          <input type="file" accept="video/*" disabled={muxBusy}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void uploadMux(shop, f); }} /></label>
        {data?.muxPlaybackId && !muxBusy ? <p className="hint"><button type="button" onClick={() => void act({ action: "profile", muxPlaybackId: "" })}>動画を削除</button></p> : null}
      </section>
      )}

      {posterOpen && (
        <PosterSheet url={`${SITE_URL}/s/${shop}`} until={pickupTo} items={flagged} today={tokyoYmd()} shop={shop}
          onClose={() => setPosterOpen(false)} onDone={show} />
      )}

      {recapOpen && data && (
        <RecapSheet items={data.items} claims={data.claims} onClose={() => setRecapOpen(false)}
          onCopied={(msg) => show(msg)} />
      )}

      {claimOpen && (
        <div className="mask drawer" role="dialog" aria-modal="true" aria-label="予約詳細"
          onClick={closeClaim}>
          <div className={`sheet drawer claim-sheet${addOpen ? " add-mode" : ""}`} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-body">
            {addOpen ? (
              <p className="tl-when claim-add-ctx">{dayLbl(claimOpen.day)} {slotTime(claimOpen.slot) || "—"}{claimWho(claimOpen) ? ` · ${claimWho(claimOpen)}` : ""}</p>
            ) : (
              <>
            <p className="tl-when">{dayLbl(claimOpen.day)} {slotTime(claimOpen.slot) || "—"}{claimOpen.status === "picked_up" ? " · 引取済" : ""}</p>
            {claimWho(claimOpen) ? <p className="hint">{claimWho(claimOpen)}</p> : null}
            {claimOpen.contactMethod ? <div className="text-sm text-muted" style={{ marginBottom: "var(--s2)" }}>{platformLabel(claimOpen.contactMethod, lang)}</div> : null}
            {claimOpen.buyerNote ? <p className="hint" style={{ whiteSpace: "pre-wrap", marginBottom: "var(--s2)" }}>備考：{claimOpen.buyerNote}</p> : null}
            {claimOpen.spotName ? (
              <p className="hint" style={{ marginBottom: "var(--s2)" }}>
                {claimOpen.spotMapsUrl
                  ? <a className="linelink" href={claimOpen.spotMapsUrl} target="_blank" rel="noopener noreferrer">{claimOpen.spotName}</a>
                  : claimOpen.spotName}
              </p>
            ) : null}
            {claimOpen.status === "booked" && claimOpen.waiters?.length ? (
              <p className="hint">バックアップ {claimOpen.waiters.map((w, i) => `${i + 1}.${w.account}`).join(" → ")}</p>
            ) : null}
            <ul className="claim-items" aria-label="依頼の品目">
              {claimList.map((it) => (
                <li key={it.id}>
                  {it.photos?.[0] ? <img src={it.photos[0]} alt="" /> : null}
                  <label className="late-check claim-keep">
                    <input type="checkbox" checked={keep.includes(it.id)}
                      disabled={keep.length <= 1 && keep.includes(it.id)}
                      onChange={() => toggleKeep(it.id)} />
                    <span>{itemLabel(it)}</span>
                  </label>
                  {it.price != null ? <span className="text-sm text-muted"><Money of={it.price} /></span> : null}
                </li>
              ))}
            </ul>
            {claimList.some((it) => it.price != null) ? (
              <p className="claim-total">合計 <Money of={cartTotal(claimList, shopItemOff(data || {}))} /></p>
            ) : null}
              </>
            )}
            {data && !pane && (claimOpen.status === "requested" || claimOpen.status === "booked") ? (
              <ClaimAddItems claim={claimOpen} shop={data as Store} busy={adding}
                open={addOpen} onOpenChange={setAddOpen}
                onAdd={(it, o) => void addToClaim(it, o)} onCreate={createOnClaim} />
            ) : null}
            </div>
            {!addOpen ? (
            <div className="sheet-actions">
            {claimOpen.status === "requested" && pane === "decline" ? (
              <div className="decline-list" role="group" aria-label="お断り理由">
                <p className="hint">丁寧なお断り文を選んでください</p>
                {DECLINE_PRESETS.map((t) => (
                  <button key={t} type="button" className="decline-opt"
                    onClick={() => claimAct({ action: "cancel", id: claimOpen.id, reason: t }, "お断りしました")}>{t}</button>
                ))}
                <button type="button" className="decline-back" onClick={() => setPane(null)}>戻る</button>
              </div>
            ) : (claimOpen.status === "requested" || claimOpen.status === "booked") && pane === "resched" ? (
              <div className="decline-list" role="group" aria-label="日程変更">
                <div className="when">
                  <span className="date-ctl"><select value={rsDay} aria-label="日付"
                    onChange={(e) => setRsDay(e.target.value)}>
                    {rsOpts.map((d) => <option key={d} value={d}>{dayLbl(d)}</option>)}
                  </select></span>
                  <div className="slots" role="group" aria-label="時間帯">
                    {slots.map((s) => (
                      <button key={s} type="button" aria-pressed={rsSlot === s}
                        className={rsSlot === s ? "slot on" : "slot"} onClick={() => setRsSlot(s)}>{s}</button>
                    ))}
                  </div>
                  {/* Any minute, not just the quick picks (e.g. 10:30, 14:45). */}
                  <input className="tp-input rs-time" type="time" step={60} value={rsSlot || ""}
                    aria-label="時間" onChange={(e) => setRsSlot(slotTime(e.target.value) || null)} />
                  {rsClash ? <p className="hint">同じ時間帯に別の依頼があります</p> : null}
                </div>
                <label className="late-check"><input type="checkbox" checked={rsOk}
                  onChange={(e) => setRsOk(e.target.checked)} />チャットで合意済み</label>
                <button type="button" className={`cta${rsOk && rsDay && rsSlot ? " go" : ""}`}
                  disabled={!rsOk || !rsDay || !rsSlot}
                  onClick={() => claimAct({ action: "reschedule", id: claimOpen.id, day: rsDay, slot: rsSlot, agreed: true }, "日程を変更しました")}>変更する</button>
                <button type="button" className="decline-back" onClick={() => setPane(null)}>戻る</button>
              </div>
            ) : (
              <div className="claim-acts">
                {keepDirty ? (
                  <button type="button"
                    onClick={() => claimAct({ action: "items", id: claimOpen.id, itemIds: keep }, "品目を更新しました")}>品目を更新</button>
                ) : null}
                {claimOpen.status === "requested" ? (
                  <>
                    <button type="button" onClick={() => setPane("decline")}>お断り</button>
                    <button type="button" onClick={() => openResched(claimOpen)}>日程変更</button>
                    <button type="button"
                      onClick={() => claimAct({ action: "confirm", id: claimOpen.id, itemIds: keep }, "確認しました")}>確認する</button>
                  </>
                ) : claimOpen.status === "booked" ? (
                  <>
                    <button type="button"
                      onClick={() => claimAct({ action: "cancel", id: claimOpen.id }, "キャンセルしました")}>キャンセル</button>
                    <button type="button" onClick={() => openResched(claimOpen)}>日程変更</button>
                    <button type="button"
                      onClick={() => claimAct({ action: "picked_up", id: claimOpen.id, itemIds: keep },
                        "ありがとう。よい体験だったらうれしいです。\nお友だちにそっと教えてもらえると、ジモティーがエルトンを雇ってくれるかも。")}>引取済</button>
                  </>
                ) : null}
              </div>
            )}
            </div>
            ) : null}
          </div>
        </div>
      )}

      {open && (
        <div className="mask drawer" role="dialog" aria-modal="true" aria-label="品目を編集" {...editMask}>
          <div className="sheet drawer edit" onClick={(e) => { e.stopPropagation(); if (itemMenu) setItemMenu(false); }}>
            <div className="sheet-body">
            <div className="pics">
              {pics.map((src, i) => {
                const st = picBusy[src];
                return (
                  <div key={src} data-pic-idx={i}
                    className={`pic-wrap${pics.length > 1 ? " sortable" : ""}${dragFrom === i ? " dragging" : ""}${dragOver === i && dragFrom !== i ? " drag-over" : ""}${st === "uploading" ? " uploading" : ""}${st === "error" ? " error" : ""}`}
                    onPointerDown={(e) => onPicPointerDown(e, i)}
                    onPointerMove={onPicPointerMove}
                    onPointerUp={onPicPointerUp}
                    onPointerCancel={onPicPointerUp}>
                    <img src={src} alt="" loading="lazy" decoding="async" draggable={false} />
                    {st === "uploading" && <span className="pic-status" aria-label="アップロード中">…</span>}
                    {st === "error" && <button type="button" className="pic-retry" onClick={() => retryPic(src)}>再試行</button>}
                  </div>
                );
              })}
              <button type="button" className={`pic-add${busyOpen ? " busy" : ""}`} aria-label="写真を追加"
                disabled={busyOpen} onClick={(e) => { e.stopPropagation(); setCamItemId(open.id); setCamOpen(true); }}>
                <Icon name="plus" size={18} />
              </button>
            </div>
            <div className="name-price">
              <label className="float"><span>名前</span>
                <input value={editName} disabled={busyOpen}
                  onChange={(e) => patchEdit("name", e.target.value)} /></label>
              <label className="float price"><span>価格</span>
                <input type="text" inputMode="text" pattern="-?[0-9]*" autoComplete="off"
                  value={editPrice} disabled={busyOpen}
                  onChange={(e) => { if (isPriceDraft(e.target.value)) patchEdit("price", e.target.value); }} /></label>
            </div>
            <label className="float">
              <span>メモ</span>
              <textarea className="grow" value={editNote} disabled={busyOpen} rows={1}
                onChange={(e) => patchEdit("note", e.target.value)} />
            </label>
            <DateField label="この日以降" optional value={editAfter}
              onChange={(v) => { if (!busyOpen) patchEdit("after", v); }} />
            {openWaiters.length > 0 ? (
              <p className="sw">バックアップ {openWaiters.map((a, i) => `${i + 1}.${a}`).join(" → ")}</p>
            ) : null}
            </div>
            <div className="sheet-actions">
            <div className="save-row" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="cta soft" disabled={busyOpen}
              onClick={() => void togglePause(open)}>
              {open.paused ? "再開" : "一時停止"}
            </button>
              <div className="save-more">
                <IconBtn name="more" label="品目メニュー" disabled={busyOpen} size={24} className="more"
                  onClick={() => setItemMenu((v) => !v)} />
                {itemMenu && (
                  <div className="menu-pop up">
                    <button type="button" className="danger" disabled={busyOpen}
                      onClick={() => { setItemMenu(false); void deleteItem(open); }}>
                      <Icon name="trash" size={16} /> 品目を削除
                    </button>
                  </div>
                )}
              </div>
            </div>
            </div>
          </div>
        </div>
      )}
      {viewPic && open && (
        <PhotoLightbox src={viewPic} onClose={() => setViewPic(null)} deleteDisabled={busyOpen}
          onDelete={() => void deletePhoto(open, viewPic)} />
      )}
      <Snack snack={snack} />
    </main>
  );
}
