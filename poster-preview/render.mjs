/**
 * Render A4 neighbor-poster previews (PNG @ ~300dpi and print PDF)
 * from current 受付中 listings. Code shape can move into a print page
 * or a server PDF route later.
 */
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import QRCode from "qrcode";
import { chromium } from "/workspace/sayonara-work/line-login/node_modules/playwright-core/index.mjs";

const __dir = dirname(fileURLToPath(import.meta.url));
const SHOTS = "/workspace/sayonara-work/shots";
const CSS = readFileSync(join(__dir, "../components/poster-print.css"), "utf8");
const data = JSON.parse(readFileSync(join(__dir, "listings.json"), "utf8"));

const SHORT = {
  "ヤマザキ paper towel holder": "ヤマザキ ペーパータオルホルダー",
  "ヤマザキ hanger": "ヤマザキ ハンガー",
  "青山デカーボ コジコジ缶（空き缶）さくらももこ": "青山デカーボ コジコジ缶",
  "フォートナム＆メイソン ミニ メリーゴーランド オルゴール缶（空き缶）": "フォートナム オルゴール缶",
};

const priceOf = (p) => (p == null ? "要相談" : p === 0 ? "無料" : `¥${p.toLocaleString("ja-JP")}`);
const displayName = (it) => {
  if (it.displayName) return it.displayName;
  if (SHORT[it.name]) return SHORT[it.name];
  const raw = (it.name || "").trim();
  if (raw.length > 28) return `${raw.slice(0, 26).replace(/[、,（(\s]+$/, "")}…`;
  return raw || "（無題）";
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));
const cap = (items, n) => ({ shown: items.slice(0, n), hidden: Math.max(0, items.length - n) });

const shop = data.shop;
const items = data.items;
const until = shop.pickupToLabel;
const url = shop.url;
const urlLabel = `sayonara.tokyo/s/${shop.slug}`;
const cta = `QRコードを読み取ると、受付中の品が見られ、引き取りを依頼できます。受け渡しは${until}。`;
const en = "Moving sale in Meguro. Pickup by December 8.";
const enCta = "Scan to see what’s still available and request a pickup.";
const more = (n) => `ほか ${n}点はQRから`;

// Photo poster: distinctive / larger pieces first, then the rest.
const FEATURED = ["2", "11", "13", "14", "12", "3", "7", "9", "10"];
const byFeature = [...items].sort((a, b) => {
  const ra = FEATURED.indexOf(a.id); const rb = FEATURED.indexOf(b.id);
  return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb);
});

const fontFace = `
@font-face {
  font-family: "Noto Sans CJK JP";
  src: url("../fonts/NotoSansCJKjp-Regular.otf") format("opentype");
  font-weight: 400 500;
  font-style: normal;
}
@font-face {
  font-family: "Noto Sans CJK JP";
  src: url("../fonts/NotoSansCJKjp-Bold.otf") format("opentype");
  font-weight: 600 700;
  font-style: normal;
}
`;

function shell(variant, body) {
  return `<!doctype html>
<html lang="ja">
<meta charset="utf-8">
<title>引っ越しセール ポスター ${variant.toUpperCase()} — ${esc(shop.area)}</title>
<style>
${fontFace}
${CSS}
body { font-weight: 400; }
</style>
<body>
${body}
</body>
</html>`;
}

function header() {
  return `
    <div class="brand"><img src="../sun-logo.png" alt=""><span>サヨナラ</span></div>
    <div class="kicker">譲ります</div>
    <h1 class="headline">引っ越しセール</h1>
    <div class="meta"><span>${esc(shop.area)}</span><span class="dot">·</span><span>${esc(until)}</span></div>
    <p class="en">${esc(en)}</p>
    <hr class="rule">
  `;
}

function foot(qr, hidden, { big = false } = {}) {
  return `
    <div class="foot${big ? " big" : ""}">
      <div class="qr">${qr}</div>
      <div class="cta">
        <p>${esc(cta)}</p>
        <p class="en-cta">${esc(enCta)}</p>
        ${hidden ? `<p class="more">${esc(more(hidden))}</p>` : ""}
        <p class="url">${esc(urlLabel)}</p>
        <p class="tiny">品は変わることがあります。いま受付中のものはQRからご確認ください。</p>
      </div>
    </div>
  `;
}

function variantA(qr) {
  const { shown, hidden } = cap(byFeature, 6);
  const cells = shown.map((it) => `
    <article class="cell">
      <div class="ph"><img src="../${esc(it.photo)}" alt="${esc(displayName(it))}"></div>
      <div class="nm">${esc(displayName(it))}</div>
      <div class="pr">${esc(priceOf(it.price))}</div>
    </article>`).join("");
  return shell("a", `
    <article class="poster a">
      ${header()}
      <div class="grid">${cells}</div>
      ${foot(qr, hidden)}
    </article>`);
}

function variantB(qr) {
  const { shown, hidden } = cap(items, 14);
  const rows = shown.map((it) => `
    <div class="row">
      <span class="nm">${esc(displayName(it))}</span>
      <span class="pr">${esc(priceOf(it.price))}</span>
    </div>`).join("");
  return shell("b", `
    <article class="poster b">
      ${header()}
      <div class="list">${rows}</div>
      ${foot(qr, hidden, { big: true })}
    </article>`);
}

function variantC(qr) {
  const { shown, hidden } = cap(byFeature, 6);
  const rows = shown.map((it) => `
    <div class="row">
      <span class="nm">${esc(displayName(it))}</span>
      <span class="pr">${esc(priceOf(it.price))}</span>
    </div>`).join("");
  const tabs = Array.from({ length: 5 }, () => `
    <div class="tab">
      <div class="cut">きりとり</div>
      <div class="tqr">${qr}</div>
      <div class="tlab">受付中を見る</div>
      <div class="turl">${esc(urlLabel)}</div>
    </div>`).join("");
  return shell("c", `
    <article class="poster c">
      <div class="body-c">
        ${header()}
        <div class="highlights">${rows}</div>
        ${foot(qr, hidden, { big: true })}
      </div>
      <p class="cut-hint">▼ 切ってお持ちください</p>
      <div class="tabs">${tabs}</div>
    </article>`);
}

const qr = await QRCode.toString(url, {
  type: "svg",
  margin: 1,
  errorCorrectionLevel: "M",
  color: { dark: "#111111", light: "#ffffff" },
});

mkdirSync(join(__dir, "html"), { recursive: true });
const html = { a: variantA(qr), b: variantB(qr), c: variantC(qr) };
for (const [k, v] of Object.entries(html)) {
  writeFileSync(join(__dir, "html", `poster-${k}.html`), v);
  console.log("wrote html/poster-" + k + ".html");
}

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"],
});

for (const key of ["a", "b", "c"]) {
  const page = await browser.newPage({
    viewport: { width: 794, height: 1123 },
    deviceScaleFactor: 3.125, // 96dpi CSS px → 300dpi
  });
  const file = join(__dir, "html", `poster-${key}.html`);
  await page.goto("file://" + file, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  await page.waitForTimeout(200);
  const png = join(SHOTS, `poster-${key}.png`);
  const pdf = join(SHOTS, `poster-${key}.pdf`);
  await page.locator(".poster").screenshot({ path: png, type: "png" });
  await page.pdf({
    path: pdf,
    format: "A4",
    printBackground: true,
    preferCSSPageSize: true,
    margin: { top: "0", right: "0", bottom: "0", left: "0" },
  });
  const box = await page.locator(".poster").boundingBox();
  console.log(key, "png", png, "pdf", pdf, "box", box);
  await page.close();
}

await browser.close();
console.log("done");
