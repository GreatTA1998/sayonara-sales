"use client";
import { useSyncExternalStore } from "react";

/** Persist: `ja` | BCP-47 primary (e.g. `en`). */
export const LANG_KEY = "ss-lang";
const EVT = "ss-lang";

/** [ja, en] — chrome only; listing seller text stays JP. */
const S: Record<string, [string, string]> = {
  "nav.post": ["投稿", "Post"],
  "nav.listings": ["投稿一覧", "My listings"],
  "nav.help": ["ヘルプ", "Help"],
  "nav.home": ["サヨナラ ホーム", "Sayonara home"],
  "pg.title": ["商品に分ける", "Group into items"],
  "pg.list": ["{n}点を出品", "List {n} items"],
  "pg.del": ["写真を削除", "Delete photo"],
  "pg.hint": ["長押しで写真を別の商品へ移動", "Hold and drag photos to another item"],
  "pg.item": ["{n}点目", "Item {n}"],
  "pg.name": ["品名", "Name"],
  "pg.price": ["価格", "Price"],
  "nav.req": ["依頼{n}件", "{n} requests"],
  "me.title": ["マイページ", "My page"],
  "me.login": ["ログイン", "Log in"],
  "me.logout": ["ログアウト", "Log out"],
  "me.lineSecure": ["LINEでセキュアにログイン中", "Signed in securely with LINE"],
  "me.lineLater": ["任意：あとでLINEでアカウントを保護できます", "Optional: secure this account with LINE later"],
  "me.buys": ["買う · 引き取り履歴", "Buys · pickup history"],
  "me.buysEmpty": ["依頼はありません", "No requests"],
  "me.cancel": ["キャンセル", "Cancel"],
  "me.resched": ["日程変更", "Reschedule"],
  "me.reschedGo": ["変更する", "Confirm"],
  "me.back": ["戻る", "Back"],
  "me.cancelOk": ["キャンセルしました", "Cancelled"],
  "me.reschedOk": ["日程を変更しました", "Rescheduled"],
  "me.buyNoAct": ["変更できる予約ではありません", "This reservation can't be changed"],
  "me.lang": ["表示言語", "Language"],
  "login.title": ["通知を受け取るには", "To get notified"],
  "login.lineBtn": ["LINEでログイン", "Sign in with LINE"],
  "bell.aria": ["お知らせ", "Notifications"],
  "bell.daily": ["毎日19時にまとめ", "Daily summary at 7pm"],
  "bell.batch": ["新着5件ごと", "Every 5 new listings"],
  "login.seg": ["使っているアプリ", "Platform"],
  "login.jimotyNote": ["ジモティーは外部URLを一切認めておらず、2年間高評価だった私のアカウントが停止されました。協力できればと思いますが、話し合いには応じてもらえていません。", "Jimoty has a zero outside URL policy and banned my top-rated account of 2 years. I wish we can collaborate but they’re not open to discussion."],
  "login.nick": ["ニックネーム", "Nickname"],
  "login.or": ["または", "or"],
  "login.lineNeed": ["このアカウントはLINEログインが必要です", "This account requires LINE login"],
  "login.hint": ["ログインが面倒なら、アプリのニックネームを入力するだけ（通知なし）", "If logging in is a hassle, just type your platform nickname (no notifications)."],
  "home.slogan": ["効率的なお引越しセール", "Efficient move-out sales"],
  "home.prose": ["引っ越しセールを、URLひとつでどこにでもシェア。買い手は品が受付中かをリアルタイムで確認でき、引き取りの依頼はすべて1ページで見られます。やりとりは、いつものアプリで。", "Share your moving sale anywhere with a URL. Buyers know if items are available in realtime, and you can see all their pick-up requests on one page. Message with apps you already use."],
  "home.tabs": ["ショップ一覧", "Shops"],
  "home.copy": ["URLコピー", "Copy URL"],
  "home.copied": ["コピーしました", "Copied"],
  "home.loading": ["読み込み中…", "Loading…"],
  "claim.busy": ["クレーム中…", "Claiming…"],
  "claim.taken": ["すでに他の人がクレーム済みです", "Someone else already claimed this shop"],
  "claim.other": ["すでに別のショップをクレーム済みです（1アカウント1ショップ）", "You already claimed another shop (one shop per account)"],
  "claim.ask": ["このショップはまだ未クレームです。オーナーならクレーム", "This shop is unclaimed. Owner? Claim it"],
  "claim.login": ["このショップはまだ未クレームです。オーナーならログインしてクレーム", "This shop is unclaimed. Owner? Log in and claim"],
  "cal.add": ["カレンダーに追加", "Add to calendar"],
  "cal.lag": ["反映に数時間かかることがあります。\n直前の変更はこのページで確認を", "Updates can take a few hours.\nCheck last-minute changes here"],
  "cal.sync": ["Googleカレンダーと自動同期", "Auto-sync with Google Calendar"],
  "cal.sync.d": ["予約がすぐ反映されます", "Bookings appear instantly"],
  "cal.sub": ["購読リンクで追加", "Subscribe via link"],
  "cal.sub.d": ["反映に数時間かかります", "Updates can take hours"],
  "cal.on": ["Google連携中", "Synced with Google"],
  "cal.off": ["連携を解除", "Disconnect"],
  "cal.ok": ["Googleカレンダーと連携しました", "Connected to Google Calendar"],
  "tips.title": ["出品のコツ", "Selling tips"],
  "tips.ai": ["ショップがあれば、Muse・Grok Bot・ClaudeなどのAIエージェントで複数のサイトに同時掲載できます。ジモティーは一番売れますが外部リンクに厳しいので、ショップURLはプロフィールに書き、出品文に「プロフィールにお知らせあり」と添えて数点だけに。ほかはFacebookマーケットプレイス、Craigslist、Karrotなど、AIで投稿しやすい場所がおすすめ。受付中かどうかが買い手にもすぐ分かるので、お互いの時間が節約できます。", "If you have a shop, an AI agent like Muse, Grok Bot or Claude can cross-post to several sites at once. Jimoty sells best, but it is strict about outside links, so put the shop URL in your profile, add 「プロフィールにお知らせあり」 to the listing, and only post a few items there. Facebook Marketplace, Craigslist, Karrot and other agent-friendly sites are a good fit too. Buyers can see upfront whether an item is still open for requests, which saves time for both of you."],
  "tips.large": ["冷蔵庫などの大型品はプロの引き取り業者へ。買取価格が良く、搬出も任せられます。", "For large items like fridges, use a professional pickup service. They pay better and handle the carrying."],
  "tips.spec": ["テニス用品やバイクなどの専門品は買取専門店へ。引き取りに来てくれる店もあります。", "For specialty items like tennis gear or motorcycles, try a trade-in shop. Some will come to pick up."],
  "tips.copy": ["プロンプトをコピー", "Copy prompt"],
  "tips.copied": ["コピーしました", "Copied"],
  "tips.poster": ["ポスターを作る", "Make poster"],
  "tips.titleShort": ["コツ", "Tips"],
  "tips.posterShort": ["ポスター", "Poster"],
  "poster.prices": ["価格を表示", "Show price"],
  "poster.save": ["保存", "Save"],
  "poster.print": ["セブン‐イレブンの「かんたんnetprint」アプリなどで、コンビニ印刷できます。", "You can print it at a convenience store, e.g. with 7-Eleven's netprint app."],
  "poster.none": ["写真付きの受付中の品がありません。", "No open items with photos yet."],
  "poster.fail": ["ポスターを作れませんでした。", "Couldn't make the poster."],
  "splash.msg": ["この日本語のサイトを翻訳しますか？", "Translate this Japanese website?"],
  "splash.yes": ["はい", "Yes"],
  "splash.stay": ["日本語のまま", "Stay in Japanese"],
  "lang.ja": ["日本語", "日本語"],
  "lang.en": ["英語", "English"],
  "buy.cta": ["引き取りを依頼", "Request pickup"],
  "buy.headerCta": ["引取依頼", "Request"],
  "buy.lineMessaged": ["メッセージ送信済み", "Messaged"],
  "buy.notes": ["備考（任意）", "Notes (optional)"],
  "badge.req": ["依頼中", "Requested"],
  "badge.booked": ["予約済", "Reserved"],
  "badge.sold": ["引取済", "Picked up"],
  "badge.reqN": ["{n}人依頼中", "{n} requesting"],
  "wait.wanted": ["バックアップ希望の方を1名以上募集中", "At least 1 back-up buyer wanted"],
  "wait.n": ["バックアップ待ち{n}人", "{n} back-up waiting"],
  "wait.you": ["あなたは{n}番目です", "You're back-up #{n}"],
  "wait.join": ["バックアップに登録", "Join as back-up"],
  "wait.leave": ["バックアップをやめる", "Leave back-up list"],
  "wait.login": ["ログインしてバックアップに登録", "Log in and enter waitlist"],
  "sort.layout": ["表示", "Layout"],
  "sort.price": ["価格順", "Price"],
  "sort.asc": ["安い順", "Low to high"],
  "sort.desc": ["高い順", "High to low"],
  "sort.spacious": ["通常", "Spacious"],
  "sort.dense": ["密集", "Dense"],
  "filter.sold": ["引取済", "Picked up"],
  "filter.reserved": ["予約済", "Reserved"],
  "filter.hiddenSold": ["引取済はチェックで表示", "Tick 引取済 to show picked-up items"],
  "filter.hiddenReserved": ["予約済はチェックで表示", "Tick 予約済 to show reserved items"],
  "filter.hiddenBoth": ["予約済・引取済はチェックで表示", "Tick the boxes to show reserved or picked-up items"],
  "cmt.title": ["質問・コメント", "Questions & comments"],
  "cmt.ph": ["商品について質問する…", "Ask about this item…"],
  "cmt.post": ["送信", "Post"],
  "cmt.login": ["サインインして送信", "Sign in and submit"],
  "cmt.lineYes": ["LINEでログイン済み", "Signed in with LINE"],
  "cmt.lineNo": ["LINE未ログイン", "Not signed in with LINE"],
  "cmt.seller": ["出品者", "Seller"],
  "cmt.del": ["削除", "Delete"],
  "cmt.delAsk": ["このコメントを削除しますか？", "Delete this comment?"],
  "cmt.wait": ["連投を防ぐため、少し待ってからもう一度どうぞ", "Please wait a few seconds before posting again"],
  "cmt.fail": ["送信できませんでした", "Couldn't post"],
  "cmt.deny": ["投稿できませんでした。連投防止のときは15秒あけてください", "Couldn't post. If you just commented, wait 15 seconds and try again."],
  "cmt.auth": ["ログイン状態を確認できませんでした。再読み込みしてからどうぞ", "Couldn't confirm sign-in. Reload and try again."],
  "cmt.net": ["通信できませんでした。接続を確認して再試行してください", "Network error. Check your connection and try again."],
  "cmt.load": ["コメントを読み込めませんでした", "Couldn't load comments"],
  "recap.ban": ["セールの振り返りを見る", "See your sale recap"],
  "recap.banSub": ["来てくれた人・売れた合計など", "People, totals, and more"],
  "recap.title": ["セールの振り返り", "Sale Recap"],
  "recap.people": ["来てくれた人", "People who came"],
  "recap.avg": ["1回あたりの平均点数", "Avg items per request"],
  "recap.sold": ["売れた合計", "Total sold"],
  "recap.home": ["新しい家を見つけた品", "Items that found a home"],
  "recap.homeN": ["{sold}/{total}点", "{sold}/{total} items"],
  "recap.v1": ["ポスター", "Poster"],
  "recap.v2": ["ストーリー", "Stories"],
  "recap.v3": ["ウォール", "Wall"],
  "recap.share": ["シェア用コピー", "Copy to share"],
  "recap.copied": ["コピーしました", "Copied"],
  "recap.close": ["閉じる", "Close"],
  "recap.tap": ["タップで次へ", "Tap for next"],
};

export function detectBrowserLang(): string {
  if (typeof navigator === "undefined") return "en";
  const raw = (navigator.languages?.[0] || navigator.language || "en").toLowerCase();
  return raw.split("-")[0] || "en";
}

export function isJa(tag: string) {
  const x = tag.toLowerCase();
  return x === "ja" || x.startsWith("ja-");
}

export function getSavedLang(): string | null {
  try {
    const v = (localStorage.getItem(LANG_KEY) || "").trim();
    return v || null;
  } catch { return null; }
}

/** Effective UI lang — Japanese until they pick. */
export function getLang(): string {
  return getSavedLang() || "ja";
}

/** Chrome target for detected browser lang (en first; more langs later). */
export function offerLang(detected = detectBrowserLang()): string {
  if (isJa(detected)) return "ja";
  return "en";
}

/** Sync <html lang> + CSS ::after badge vars (--b-req/booked/sold). */
export function applyLangDom(lang: string) {
  if (typeof document === "undefined") return;
  const r = document.documentElement;
  r.lang = isJa(lang) ? "ja" : lang;
  for (const [css, key] of [
    ["--b-req", "badge.req"],
    ["--b-booked", "badge.booked"],
    ["--b-sold", "badge.sold"],
  ] as const) {
    r.style.setProperty(css, JSON.stringify(t(key, lang)));
  }
}

export function setLang(tag: string) {
  const v = (tag || "ja").trim() || "ja";
  try { localStorage.setItem(LANG_KEY, v); } catch { /* ignore */ }
  applyLangDom(v);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVT));
}

export function needSplash(): boolean {
  return !getSavedLang() && !isJa(detectBrowserLang());
}

export function langLabel(tag: string, inLang = tag): string {
  const pair = S[`lang.${tag}`];
  if (pair) return isJa(inLang) ? pair[0] : pair[1];
  try { return new Intl.DisplayNames([inLang], { type: "language" }).of(tag) || tag; }
  catch { return tag; }
}

export function t(key: string, lang = getLang(), vars?: Record<string, string | number>): string {
  const pair = S[key];
  let s = pair ? (isJa(lang) ? pair[0] : pair[1]) : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); };
}

export function useLang() {
  return useSyncExternalStore(subscribe, getLang, () => "ja");
}

export function useNeedSplash() {
  return useSyncExternalStore(subscribe, needSplash, () => false);
}
