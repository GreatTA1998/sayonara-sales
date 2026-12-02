"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { byPrice, hiddenHintKey, Listings, ListingTools, money, Seg, useDense, usePriceDir, useShowReserved, useShowSold, visibleItems } from "@/components/photo-listing";
import { ItemComments } from "@/components/item-comments";
import { ShopBell } from "@/components/shop-bell";
import { LoginMenu } from "@/components/soft-login";
import { PhotoLightbox } from "@/components/photo-lightbox";
import { useBodyScrollLock, useMaskDismiss } from "@/components/snack";
import { afterLbl, dayLbl, moveOutLeft, tokyoYmd } from "@/lib/days";
import { WL_KEY } from "@/components/line-oauth";
import { bookShop, findOwnedShop, joinWaitLive, leaveWaitLive, listenShop } from "@/lib/live";
import { t, useLang } from "@/lib/lang";
import { CHECKOUT_PLATFORMS, platformOpts } from "@/lib/platforms";
import { notifyLine, notifyOwnerRequest } from "@/lib/notify";
import {
  adminPath, applyLineSession, getId, getLineUid, getName, openShop, pushBuy, subscribeAuth,
} from "@/lib/shop";
import {
  bookableDays, cartAfter, cartDiscount, cartRule, cartTotal, itemFlags, shopContact, shopItemOff,
  shopPublished, shopSlots, slotTaken, slotTime, takenSlots, type Store,
} from "@/lib/store";
import { extHref, telHref } from "@/lib/sale";

type Item = {
  id: string; name: string; price: number | null; note?: string;
  taken: boolean; sold?: boolean; reqN?: number; waitN?: number; when?: string; photos?: string[];
  availableAfter?: string; after?: string;
  /** Booked claim waiter accounts (FIFO) — match leave/join against live identity keys. */
  waitAs?: string[];
};
type State = {
  address: string; bio?: string; muxPlaybackId?: string; facebookUrl?: string;
  days: string[]; slots: string[]; taken: Record<string, string[]>;
  moveOut?: string;
  lineInviteUrl?: string | null; phone?: string | null; craigslist?: string; otherUrl?: string;
  items: Item[];
  itemOff?: number; rule?: string | null;
  published?: boolean; ownerUid?: string; ownerLineUid?: string;
};
type Receipt = { day: string; slot: string; total?: number };
type Method = "craigslist" | "line" | "phone" | "facebook" | "other" | "jimoty";
type Props = {
  shop: string; /** Flatten padding when embedded on home. */ embed?: boolean;
  onReady?: () => void;
};
const CH = { craigslist: ["Craigslist", "メッセージ済み", "Craigslist名"], line: ["LINE", "メッセージ送信済み", "LINE名"],
  phone: ["電話", "メッセージ済み", "電話番号"], facebook: ["Facebook", "メッセージ済み", "Facebook名"],
  other: ["その他", "メッセージ済み", "お名前"], jimoty: ["ジモティー", "メッセージ済み", "ジモティー名（依頼の識別）"] } as const;

/** Confirmed only — pending is disclaimer + still 依頼可. */
const locked = (i: Item) => i.taken;
/** dig5 + Jimoty/LINE name + in-sheet draft — snap-time keys alone missed the draft name. */
const mineKeys = (...extra: string[]) =>
  [...new Set([getId(), getName(), ...extra].map((s) => s.trim()).filter(Boolean))];

function toBuyerState(shop: string, s: Store): State {
  const days = bookableDays(s);
  const slots = shopSlots(s);
  const off = shopItemOff(s);
  const taken: Record<string, string[]> = {};
  for (const d of days) taken[d] = takenSlots(s, d);
  return {
    address: s.address, bio: s.bio || "", muxPlaybackId: s.muxPlaybackId || "",
    facebookUrl: s.facebookUrl || "", craigslist: s.craigslist || "", otherUrl: s.otherUrl || "",
    days, slots, taken,
    moveOut: s.moveOut || s.pickupTo || "",
    lineInviteUrl: shopContact(shop, s).lineInviteUrl || null, phone: shopContact(shop, s).phone || null,
    published: shopPublished(shop, s), ownerUid: s.ownerUid, ownerLineUid: s.ownerLineUid,
    itemOff: off, rule: cartRule(off),
    items: s.items.filter((i) => !i.paused).map((it) => {
      const { id, name, price, note, photos, availableAfter } = it;
      const after = availableAfter && availableAfter > tokyoYmd() ? afterLbl(availableAfter) : "";
      return {
        id, name, price, note, photos: photos || [],
        ...(availableAfter ? { availableAfter } : {}),
        ...(after ? { after } : {}),
        ...itemFlags(s, it),
      };
    }),
  };
}

/** src is a React prop (a re-render can't wipe it), MP4 for every browser: desktop Chrome says "maybe" to HLS
 *  in canPlayType, then fails with NotSupportedError. preload="none" keeps it lazy; play() stays in the tap. */
function TourPlayer({ id }: { id: string }) {
  const [on, setOn] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  return <div className="tour">{/* muted (unmute in controls); no PiP / AirPlay / download / speed */}
    <video ref={ref} title="内見動画" src={`https://stream.mux.com/${id}/highest.mp4`} poster={`https://image.mux.com/${id}/thumbnail.webp`} controls={on} muted playsInline preload="none" onPlay={() => setOn(true)}
      disablePictureInPicture disableRemotePlayback x-webkit-airplay="deny" controlsList="nodownload noplaybackrate noremoteplayback" />
    {on ? null : <button type="button" className="tour-facade" aria-label="内見動画を再生" onClick={() => { setOn(true); void ref.current?.play(); }}><span className="tour-play" /></button>}
  </div>;
}

export default function ShopBuyerView({ shop, embed, onReady }: Props) {
  const [state, setState] = useState<State | null>(null);
  const [day, setDay] = useState("");
  const cartKey = `ss-cart-${shop}`;
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [viewPic, setViewPic] = useState<string | null>(null);
  const [checkout, setCheckout] = useState(false);
  const [login, setLogin] = useState(false);
  const [slot, setSlot] = useState<string | null>(null);
  const [custom, setCustom] = useState("");
  const [method, setMethod] = useState<Method | null>(null);
  const [lineName, setLineName] = useState("");
  const knownName = useSyncExternalStore(subscribeAuth, getName, () => "");
  const lineUid = useSyncExternalStore(subscribeAuth, getLineUid, () => "");
  const myShop = useSyncExternalStore(subscribeAuth, getId, () => "");
  const lang = useLang();
  const [chanOk, setChanOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [priceDir, setPriceDir] = usePriceDir();
  const [dense, setDense] = useDense();
  const [showSold, setShowSold] = useShowSold();
  const [showReserved, setShowReserved] = useShowReserved();
  const [ownedId, setOwnedId] = useState("");
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const open = (openId && state?.items.find((i) => i.id === openId)) || null;
  const myKeys = mineKeys(lineName);
  const facebookUrl = (state?.facebookUrl || "").trim();
  const lineUrl = (state?.lineInviteUrl || "").trim(), phoneDisp = (state?.phone || "").trim();
  const craigslist = (state?.craigslist || "").trim();
  const otherUrl = (state?.otherUrl || "").trim();
  const otherHref = extHref(otherUrl);
  const canOther = !!otherUrl;
  const methodOpts = [
    ...platformOpts(lang, CHECKOUT_PLATFORMS.filter((id) => id !== "jimoty")),
    ...(canOther ? [["other", CH.other[0]] as [Method, string]] : []),
    ...platformOpts(lang, ["jimoty"]),
  ];
  const clMail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(craigslist) ? `mailto:${craigslist}` : "";
  const sellerHref: Record<Method, string> = { line: lineUrl, craigslist: clMail, facebook: facebookUrl, phone: telHref(phoneDisp), other: otherHref, jimoty: "" };
  const sellerLbl: Record<Method, string> = { line: lineUrl ? "LINE招待リンク" : "", craigslist, facebook: facebookUrl ? "Facebook Marketplace" : "", phone: phoneDisp, other: otherHref ? "その他の連絡先" : otherUrl, jimoty: "" };
  const sellerOf = (m: Method) => ({ href: sellerHref[m], lbl: sellerLbl[m] });
  const hasSeller = (m: Method) => !!(sellerOf(m).href || sellerOf(m).lbl);
  const moveOutDays = moveOutLeft(state?.moveOut ? [state.moveOut] : []);
  const barMove = moveOutDays == null ? ""
    : moveOutDays === 0 ? t("buy.moveOutToday", lang)
    : moveOutDays === 1 ? t("buy.moveOutOne", lang)
    : t("buy.moveOut", lang, { n: moveOutDays });
  const loggedIn = !!(knownName || lineUid);
  const hardLine = !!lineUid;
  /** Own shop (ownerUid / soft pointer / LINE uid) → 出品を管理. */
  const isMine = ownedId === shop || myShop === shop
    || (!!lineUid && state?.ownerLineUid === lineUid);
  const contactVal = lineName.trim();

  useEffect(() => {
    let fromUrl = "";
    try { fromUrl = new URLSearchParams(window.location.search).get("item") || ""; } catch { /* ignore */ }
    setOpenId(fromUrl || null); setCheckout(false); setReceipt(null); setViewPic(null); setBusy(false); setErr(null);
    try {
      const raw = JSON.parse(localStorage.getItem(cartKey) || "[]");
      if (Array.isArray(raw)) setPicked(new Set(raw.map(String)));
    } catch { /* ignore */ }
    const unsub = listenShop(shop, (s) => {
      const next = toBuyerState(shop, s);
      setState(next);
      onReadyRef.current?.();
      setOpenId((id) => {
        const want = id || fromUrl;
        return want && next.items.some((i) => i.id === want) ? want : null;
      });
      setDay((d) => (d && next.days?.includes(d) ? d : (next.days?.[0] || "")));
    }, (e) => setErr(e.message || "読み込みに失敗しました"));
    const n = getName();
    if (n) setLineName(n);
    else void applyLineSession().then((s) => { if (s?.name) setLineName(s.name); });
    return unsub;
  }, [shop, cartKey]);

  useEffect(() => {
    if (!loggedIn) { setOwnedId(""); return; }
    let dead = false;
    void findOwnedShop().then((id) => { if (!dead) setOwnedId(id); }).catch(() => { if (!dead) setOwnedId(""); });
    return () => { dead = true; };
  }, [loggedIn, lineUid, knownName]);

  /** After「LINEでログインして並ぶ」OAuth — join once, then clear. */
  useEffect(() => {
    let raw = "";
    try { raw = sessionStorage.getItem(WL_KEY) || ""; } catch { return; }
    if (!raw.startsWith(`${shop}|`)) return;
    const itemId = raw.slice(shop.length + 1);
    if (!itemId || !lineUid) return;
    const n = getName();
    if (!n) return;
    try { sessionStorage.removeItem(WL_KEY); } catch { /* ignore */ }
    void (async () => {
      setBusy(true); setErr(null); setOpenId(itemId);
      try {
        await joinWaitLive(shop, itemId, n, mineKeys(n), lineUid);
        notifyLine(lineUid, "waitlist");
        setState((prev) => prev && {
          ...prev,
          items: prev.items.map((it) => {
            if (it.id !== itemId) return it;
            const was = it.waitAs?.includes(n);
            return {
              ...it,
              waitN: was ? (it.waitN || 0) : (it.waitN || 0) + 1,
              waitAs: [...new Set([...(it.waitAs || []), n])],
            };
          }),
        });
      } catch (e) { setErr(e instanceof Error ? e.message : "失敗しました"); }
      finally { setBusy(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop, knownName, lineUid]);
  useBodyScrollLock(!!open || checkout);
  useEffect(() => {
    if (!open && !checkout) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (viewPic) { setViewPic(null); return; }
      if (checkout) setCheckout(false);
      else setOpenId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, checkout, viewPic]);

  const gridItems = [...(state?.items || [])].sort(byPrice(priceDir));
  const listItems = visibleItems(gridItems, showSold, showReserved);
  const hiddenHint = listItems.length === 0 ? hiddenHintKey(gridItems, showSold, showReserved) : null;
  const pickedItems = (state?.items || []).filter((i) => picked.has(i.id) && !locked(i));
  const waitItems = (state?.items || []).filter((i) => i.waitAs?.some((a) => myKeys.includes(a)));
  const after = cartAfter(pickedItems);
  const shopDays = state?.days || [];
  const days = after ? shopDays.filter((d) => d >= after) : shopDays;
  const afterBlocks = !!(after && shopDays.some((d) => d < after));
  useEffect(() => {
    const next = after ? (state?.days || []).filter((d) => d >= after) : (state?.days || []);
    if (!next.length) { if (day) setDay(""); return; }
    if (!next.includes(day)) { setDay(next[0]); setSlot(null); }
  }, [state?.days, after, day]);
  const offerSlots = state?.slots || [];
  const customOn = !!custom && slot === custom;
  /** Quick picks or any minute (like 日程変更); only an overlap with a booked time blocks. */
  const clash = !!slot && slotTaken(state?.taken?.[day] || [], slot);
  const itemOff = shopItemOff({ itemOff: state?.itemOff });
  const cartOff = cartDiscount(pickedItems.length, itemOff);
  const canSend = !!slot && !clash && !!method && method !== "jimoty" && method !== "phone" && !!contactVal
    && (!hasSeller(method) || chanOk) && pickedItems.length > 0 && (!after || day >= after);
  const rule = state?.rule || null;

  function toggle(id: string) {
    const it = state?.items.find((i) => i.id === id);
    if (!it || locked(it)) return;
    setPicked((p) => {
      const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id);
      try { localStorage.setItem(cartKey, JSON.stringify([...n])); } catch { /* ignore */ }
      return n;
    });
  }

  async function joinWait(id: string) {
    const n = (getName() || lineName).trim();
    if (!n) { setErr("ログインしてください"); return; }
    if (!lineUid && !getName()) openShop(n);
    setLineName(n); setErr(null); setBusy(true);
    try {
      await joinWaitLive(shop, id, n, mineKeys(n), lineUid);
      if (lineUid) notifyLine(lineUid, "waitlist");
      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) => {
            if (it.id !== id) return it;
            const was = it.waitAs?.includes(n);
            return {
              ...it,
              waitN: was ? (it.waitN || 0) : (it.waitN || 0) + 1,
              waitAs: [...new Set([...(it.waitAs || []), n])],
            };
          }),
        };
      });
    } catch (e) { setErr(e instanceof Error ? e.message : "失敗しました"); }
    finally { setBusy(false); }
  }

  async function leaveWait(id: string) {
    const keys = mineKeys(lineName);
    if (!keys.length) { setErr("ログインしてください"); return; }
    setErr(null); setBusy(true);
    try {
      await leaveWaitLive(shop, id, keys);
      setState((prev) => prev && {
        ...prev,
        items: prev.items.map((it) => {
          if (it.id !== id) return it;
          const nextAs = (it.waitAs || []).filter((a) => !keys.includes(a));
          return { ...it, waitAs: nextAs, waitN: nextAs.length };
        }),
      });
    } catch (e) { setErr(e instanceof Error ? e.message : "失敗しました"); }
    finally { setBusy(false); }
  }

  function closeDetail() { setViewPic(null); setOpenId(null); }
  const detailMask = useMaskDismiss(closeDetail);

  async function book() {
    const itemIds = pickedItems.map((i) => i.id);
    if (!itemIds.length || !slot || !method || !contactVal || busy || !canSend) return;
    setBusy(true); setErr(null);
    setState((prev) => prev && {
      ...prev,
      items: prev.items.map((it) => itemIds.includes(it.id) ? { ...it, reqN: (it.reqN || 0) + 1 } : it),
      taken: { ...prev.taken, [day]: [...new Set([...(prev.taken[day] || []), slot])] },
    });
    try {
      const data = await bookShop(shop, {
        day, slot, itemIds, contactMethod: method, contact: contactVal,
        lineUid: lineUid || undefined,
      });
      if (method === "craigslist" || method === "facebook" || (method === "line" && !hardLine)) openShop(contactVal, method);
      pushBuy({
        code: String(data.code || ""), shop, day, slot,
        items: Array.isArray(data.items) ? data.items.map(String) : [],
      });
      notifyOwnerRequest(shop, {
        buyer: contactVal, items: Array.isArray(data.items) ? data.items.map(String) : [],
        day, slot,
      });
      setCheckout(false); setOpenId(null);
      setReceipt({ day, slot, total: data.total });
      setPicked(new Set());
      try { localStorage.removeItem(cartKey); } catch { /* ignore */ }
      setSlot(null); setCustom(""); setMethod(null); setChanOk(false);
    } catch (e) { setErr(e instanceof Error ? e.message : "失敗しました"); }
    finally { setBusy(false); }
  }

  if (receipt) {
    return (
      <main className="wrap">
        <h1>ありがとう。依頼を受けました</h1>
        <p className="hint">{dayLbl(receipt.day)} {slotTime(receipt.slot) || receipt.slot} · {money(receipt.total ?? 0)}。選んだ連絡方法で、だいたい2日以内に返事します。履歴は下の名前から。</p>
        <button type="button" className="dark" onClick={() => setReceipt(null)}>一覧に戻る</button>
      </main>
    );
  }

  if (!state) {
    return (
      <main className={`buy${embed ? " embed" : ""}`} aria-busy={!err || undefined}>
        {err ? <div className="err">{err}</div> : null}
      </main>
    );
  }

  const soldOpen = !!open?.sold;
  const takenOpen = !!open?.taken && !soldOpen;
  const onOpen = open ? picked.has(open.id) : false;
  const waiting = !!open?.waitAs?.some((a) => myKeys.includes(a));
  const openPics = open?.photos || [];
  const canWaitSoft = !!(getName() || lineName).trim() || hardLine;
  const muxId = (state?.muxPlaybackId || "").trim();

  return (
    <main className={`buy${embed ? " embed" : " shop-in"}`}>
      <header className="bar">
        <span className="area">{(state.address || "").trim()}</span>
        <span className="span">{barMove}</span>
        <span className="bar-end">
        <ShopBell shop={shop} />
        <button type="button" className="req cart" aria-label={`${t("buy.cta", lang)} (${pickedItems.length})`}
          onClick={() => {
            const n = getName();
            if (n) setLineName(n);
            setOpenId(null); setSlot(null); setChanOk(false); setErr(null); setCheckout(true);
            setMethod("line");
          }}>
          <span className="cart-ico-wrap" aria-hidden="true">
            <svg className="cart-ico" viewBox="0 0 24 24" width="22" height="22"><circle cx="9" cy="20" r="1.6" fill="currentColor"/><circle cx="18" cy="20" r="1.6" fill="currentColor"/><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l2 12h11l2-8H7"/></svg>
            <span className={`cart-count${pickedItems.length > 9 ? " wide" : ""}`}>{pickedItems.length}</span>
          </span>{t("buy.cta", lang)}
        </button>
        </span>
      </header>
      {state.bio ? <p className="hint bio">{state.bio}</p> : null}
      {muxId ? <TourPlayer id={muxId} /> : null}
      {(craigslist || facebookUrl || otherUrl || rule) ? (
        <p className="ext-links">
          {rule ? <span className="ask">{rule}</span> : null}
          {craigslist ? <span className="ext-link">{craigslist}</span> : null}
          {facebookUrl ? (
            <a className="ext-link fb" href={facebookUrl} target="_blank" rel="noopener noreferrer">
              Facebook Marketplace
            </a>
          ) : null}
          {otherUrl ? (otherHref ? (
            <a className="ext-link" href={otherHref} target="_blank" rel="noopener noreferrer">その他</a>
          ) : <span className="ext-link">{otherUrl}</span>) : null}
        </p>
      ) : null}
      {isMine && !embed && (
        <div className="claim-banner">
          <Link className="cta go" href={adminPath(shop)} prefetch>{t("claim.manage", lang)}</Link>
        </div>
      )}
      {err && !checkout && !open && <div className="err">{err}</div>}
      {gridItems.length > 0 && (
        <ListingTools dir={priceDir} onDir={setPriceDir} dense={dense} onDense={setDense}
          showSold={showSold} onShowSold={setShowSold}
          showReserved={showReserved} onShowReserved={setShowReserved} />
      )}
      {hiddenHint && (
        <p className="list-hidden-hint">{t(hiddenHint, lang)}</p>
      )}
      <Listings items={listItems} dense={dense}
        onSelect={(it) => { setErr(null); setOpenId(it.id); }}
        classNameFor={(item) => `${picked.has(item.id) ? "on" : ""}${item.sold ? " sold" : item.taken ? " booked" : item.reqN ? " req" : ""}`.trim()} />
      {open && !checkout && (
        <div className="mask drawer" role="dialog" aria-modal="true" aria-label={open.name} {...detailMask}>
          <div className="sheet drawer" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-body">
            {openPics.length > 0 && <div className="pics">{openPics.map((src) => <img key={src} src={src} alt="" loading="lazy" decoding="async" onClick={() => setViewPic(src)} />)}</div>}
            <div className="dr-side">
              <div className="sp">{money(open.price)}</div>
              <h2>{open.name}</h2>
              {open.note ? <p className="sn">{open.note}</p> : null}
              {open.availableAfter && open.availableAfter > tokyoYmd() ? (
                <p className="hint">{dayLbl(open.availableAfter)}以降受取可</p>
              ) : null}
              {soldOpen ? (
                <p className="sw sold">{t("badge.sold", lang)}</p>
              ) : takenOpen ? (
                <>
                  <p className="sw sold">{t("badge.booked", lang)}{open.when ? ` — ${open.when}` : ""}</p>
                  <p className="sn">{t("wait.wanted", lang)}</p>
                  {waiting ? (
                    <p className="hint">{t("wait.you", lang, { n: (open.waitAs || []).findIndex((a) => myKeys.includes(a)) + 1 })}</p>
                  ) : open.waitN ? <p className="hint">{t("wait.n", lang, { n: open.waitN })}</p> : null}
                  {err && <div className="err">{err}</div>}
                </>
              ) : (
                open.reqN ? <p className="sw">{t("badge.reqN", lang, { n: open.reqN })}</p> : null
              )}
              <ItemComments shop={shop} itemId={open.id} isOwner={isMine} itemName={open.name} />
            </div>
            </div>
            {!soldOpen && (
              <div className="sheet-actions">
                {takenOpen ? (
                  waiting ? (
                    <button type="button" className="cta soft" disabled={busy}
                      onClick={() => void leaveWait(open.id)}>{t("wait.leave", lang)}</button>
                  ) : <button type="button" className="cta go" disabled={busy} onClick={() => (canWaitSoft ? void joinWait(open.id) : setLogin(true))}>
                    {t(canWaitSoft ? "wait.join" : "wait.login", lang)}</button>
                ) : (
                  <button type="button" className={`cta${onOpen ? " soft" : " go"}`}
                    onClick={() => { toggle(open.id); closeDetail(); }}>
                    {onOpen ? "外す" : "カートに入れる"}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {login && open ? <LoginMenu onClose={() => setLogin(false)} onDone={() => void joinWait(open.id)}
        onNavigate={() => { try { sessionStorage.setItem(WL_KEY, `${shop}|${open.id}`); } catch { /* */ } }} /> : null}
      {viewPic && open && (
        <PhotoLightbox src={viewPic} onClose={() => setViewPic(null)} />
      )}
      {checkout && (
        <div className="mask drawer" role="dialog" aria-modal="true" aria-label={t("buy.cta", lang)}
          onClick={() => { setCheckout(false); setErr(null); }}>
          <div className="sheet drawer checkout" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-body">
            <h2>{t("buy.cta", lang)}</h2>
            <div className="when">
              <span className="date-ctl"><select value={day} aria-label="日付" onChange={(e) => { setDay(e.target.value); setSlot(null); }}>
                {days.map((d) => <option key={d} value={d}>{dayLbl(d)}</option>)}
              </select></span>
              <div className="slots" role="group" aria-label="時間帯">
                {offerSlots.map((s) => {
                  const taken = slotTaken(state?.taken?.[day] || [], s);
                  return (
                    <button key={s} type="button"
                      className={`slot${taken ? " taken" : ""}${!taken && !customOn && slot === s ? " on" : ""}`}
                      disabled={taken} aria-disabled={taken}
                      aria-pressed={!taken && !customOn && slot === s}
                      aria-label={taken ? `${s} 予約済` : s}
                      onClick={taken ? undefined : () => setSlot(s)}>
                      <span className="slot-t">{s}</span>
                    </button>
                  );
                })}
                <label className={`slot pick${customOn ? " on" : ""}${custom ? " set" : ""}`}>
                  <span className="slot-t">{custom || "他の時間"}</span>
                  <input type="time" step={60} value={custom}
                    aria-label="他の時間"
                    onFocus={() => { if (custom) setSlot(custom); }}
                    onChange={(e) => {
                      const t = slotTime(e.target.value);
                      if (t && offerSlots.includes(t) && !slotTaken(state?.taken?.[day] || [], t)) {
                        setCustom(""); setSlot(t); return;
                      }
                      setCustom(t); setSlot(t || null);
                    }} />
                </label>
              </div>
              {clash ? <p className="sw">その時間帯は埋まっています</p> : null}
            </div>
            {afterBlocks && after ? (
              <p className="hint">一部の品は{dayLbl(after)}以降に受け取れます</p>
            ) : null}
            {!days.length ? <p className="sw">予約できる日がありません。</p> : null}
            <p className="total">現金合計 {money(cartTotal(pickedItems, itemOff))}</p>
            {cartOff > 0 ? (
              <p className="hint">まとめ買い −{money(cartOff)}（1点¥{itemOff.toLocaleString("ja-JP")}×{pickedItems.length}）</p>
            ) : null}
            <ul className="claim-items">{pickedItems.map((i) => (
              <li key={i.id}><span>{i.name?.trim() || "無題"}</span><span>{money(i.price)}</span></li>
            )).concat(waitItems.map((i) => (
              <li key={i.id}><span>{i.name?.trim() || "無題"} · キャンセル待ち</span><span>{money(i.price)}</span></li>
            )))}</ul>
            <div className="field contact"><span>連絡方法</span>
              <Seg label="連絡方法" value={method || ""} onPick={(v) => { setMethod(v as Method); setChanOk(false); }}
                opts={methodOpts} />
              {method === "jimoty" ? <p className="hint">{t("login.jimotyNote", lang)}</p> : method && <>
                {hasSeller(method) ? (
                  <div className="linebox">
                    {sellerOf(method).href ? <a className={method === "facebook" ? "linelink fb" : method === "line" ? "linelink" : "ext-link"} target="_blank" rel="noopener noreferrer"
                      href={sellerOf(method).href}>{sellerOf(method).lbl}</a> : <span>{sellerOf(method).lbl}</span>}
                    <label className="late-check"><input type="checkbox" checked={chanOk}
                      onChange={(e) => setChanOk(e.target.checked)} />{method === "line" ? t("buy.lineMessaged", lang) : CH[method][1]}</label>
                  </div>
                ) : null}
                <label className="float"><span>{CH[method][2]}</span>
                  <input value={lineName} onChange={(e) => setLineName(e.target.value)}
                    placeholder={method === "craigslist" ? "表示名またはメール" : method === "phone" ? "080-0000-0000" : "表示名"}
                    inputMode={method === "phone" ? "tel" : "text"} autoComplete="nickname"
                    enterKeyHint="done" /></label>
              </>}
            </div>
            {err && <div className="err">{err}</div>}
            </div>
            <div className="sheet-actions">
            <button type="button" className={`cta${canSend ? " go" : ""}`} disabled={busy || !canSend}
              onClick={() => void book()}>{busy ? "送信中…" : t("buy.cta", lang)}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
