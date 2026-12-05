import { PAY_COLOR } from "./money";
import { jpegPdf, type PosterModel } from "./poster";

/** A4 at 300dpi. All sizes below are in mm / pt so the layout reads like the printed page. */
const W = 2480, H = 3508;
const mm = (v: number) => (v * 300) / 25.4, pt = (v: number) => (v * 300) / 72;
const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic",Meiryo,sans-serif';
const ORANGE = "#F38A00", INK = "#111";

const load = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => ok(img);
  img.onerror = () => ok(null);
  img.src = src;
});

/** Wrap by character (CJK-safe) into at most `max` lines, ellipsis on overflow. */
function wrap(c: CanvasRenderingContext2D, text: string, w: number, max: number) {
  const lines: string[] = [];
  let cur = "";
  for (const ch of text) {
    if (cur && c.measureText(cur + ch).width > w) { lines.push(cur); cur = ""; }
    if (cur || ch !== " ") cur += ch;
  }
  if (cur) lines.push(cur);
  if (lines.length <= max) return lines;
  const out = lines.slice(0, max);
  let last = out[max - 1];
  while (last && c.measureText(`${last}…`).width > w) last = last.slice(0, -1);
  out[max - 1] = `${last}…`;
  return out;
}

export async function makePosterPdf(m: PosterModel): Promise<Blob> {
  const pics = Promise.all(m.shown.map((s) => load(s.photo)));
  const [qrLib, logo] = await Promise.all([import("qrcode"), load("/sun-logo.png")]);
  const photos = await pics;
  await document.fonts?.ready;
  const create = (qrLib.default || qrLib).create;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
  c.textBaseline = "alphabetic";
  const text = (s: string, x: number, y: number, size: number, color = INK, align: CanvasTextAlign = "left") => {
    c.font = `700 ${pt(size)}px ${FONT}`; c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y);
  };

  const M = mm(12), cw = W - 2 * M;
  let y = M;

  // Header: addressed to the residents. Everything 20pt+.
  text("同じマンションの皆さまへ", M, (y += pt(40)), 40);
  text("引っ越します。譲ります。", M, (y += pt(36)), 30, ORANGE);
  text("同じ建物なので、受け渡しが簡単です。", M, (y += pt(34)), 23);
  if (m.until) text(`受け渡しは${m.until}まで`, M, (y += pt(32)), 23);
  y += mm(6);

  // Footer block height is fixed so the photo grid takes whatever is left.
  const qrSize = mm(54), foot = qrSize + mm(7);
  const cols = m.shown.length > 1 ? 2 : 1, rows = Math.ceil(m.shown.length / cols), gap = mm(5), label = pt(2 * 21 * 1.2) + mm(3);
  const cellW = (cw - gap * (cols - 1)) / cols;
  const ph = Math.min(cellW, (H - M - foot - y - gap * (rows - 1)) / rows - label);

  m.shown.forEach((s, i) => {
    const x = M + (i % cols) * (cellW + gap), top = y + Math.floor(i / cols) * (ph + label + gap), img = photos[i] as HTMLImageElement | null;
    c.fillStyle = "#f3f3f3"; c.fillRect(x, top, cellW, ph);
    if (img) {
      const k = Math.max(cellW / img.width, ph / img.height), sw = cellW / k, sh = ph / k;
      c.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, top, cellW, ph);
    }
    // Price pill on the photo keeps the label short.
    c.font = `700 ${pt(26)}px ${FONT}`;
    const pw = c.measureText(s.price).width + mm(6), phh = pt(26) * 1.5;
    c.fillStyle = "#fff"; c.fillRect(x, top + ph - phh, pw, phh);
    text(s.price, x + mm(3), top + ph - phh / 2 + pt(26) * 0.36, 26, s.price.startsWith("+") ? PAY_COLOR : INK);
    c.font = `700 ${pt(21)}px ${FONT}`;
    wrap(c, s.name, cellW, 2).forEach((l, n) => text(l, x, top + ph + pt(21) * 1.15 + n * pt(21) * 1.2 + mm(1.5), 21));
  });

  // Footer: large QR + one clear action.
  const fy = H - M - qrSize;
  const qr = create(m.url, { errorCorrectionLevel: "M" }), n = qr.modules.size, quiet = 2, u = qrSize / (n + 2 * quiet);
  c.fillStyle = "#fff"; c.fillRect(M, fy, qrSize, qrSize);
  c.fillStyle = INK;
  for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.modules.get(r, q)) c.fillRect(Math.round(M + (q + quiet) * u), Math.round(fy + (r + quiet) * u), Math.ceil(u), Math.ceil(u));
  const tx = M + qrSize + mm(8);
  let ty = fy + pt(30);
  text("QRから引き取り依頼", tx, ty, 28);
  text("受付中の品が見られます", tx, (ty += pt(30)), 21);
  if (m.more > 0) text(`ほか ${m.more}点`, tx, (ty += pt(36)), 28, ORANGE);
  text(m.url.replace(/^https?:\/\//, ""), tx, fy + qrSize - mm(1), 18);
  if (logo) {
    const lw = mm(26), lh = (lw * logo.height) / logo.width;
    c.drawImage(logo, W - M - lw, fy + qrSize - lh - mm(8), lw, lh);
    text("サヨナラ", W - M, fy + qrSize - mm(1), 18, ORANGE, "right");
  }

  const jpeg: Blob = await new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("toBlob"))), "image/jpeg", 0.92));
  return new Blob([jpegPdf(new Uint8Array(await jpeg.arrayBuffer()), W, H)], { type: "application/pdf" });
}
