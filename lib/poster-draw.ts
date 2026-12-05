import { POSTER_H, POSTER_W, type PosterModel, type PosterOpts } from "./poster";

/** A4 at 300dpi. Sizes are in mm / pt so the layout reads like the printed page. */
const W = POSTER_W, H = POSTER_H;
const mm = (v: number) => (v * 300) / 25.4, pt = (v: number) => (v * 300) / 72;
const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic",Meiryo,sans-serif';

const load = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => ok(img);
  img.onerror = () => ok(null);
  img.src = src;
});

/** Read JPEG SOF0/SOF2 dimensions (independent of the display CSS). */
export function jpegSize(b: Uint8Array) {
  let i = 2;
  while (i + 8 < b.length) {
    if (b[i] !== 0xff) break;
    const m = b[i + 1], n = (b[i + 2] << 8) | b[i + 3];
    if (m === 0xc0 || m === 0xc2) return { w: (b[i + 7] << 8) | b[i + 8], h: (b[i + 5] << 8) | b[i + 6] };
    i += 2 + n;
  }
  return { w: 0, h: 0 };
}

function cover(c: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, tw: number, th: number) {
  const k = Math.max(tw / img.naturalWidth, th / img.naturalHeight);
  const sw = tw / k, sh = th / k;
  c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, tw, th);
}

/** Full-page A4 JPEG: heading, square photo grid, QR. Never uses the viewport or CSS layout. */
export async function drawPoster(m: PosterModel, o: PosterOpts): Promise<Blob> {
  const QR = await import("qrcode");
  const qs = Math.round(mm(56));
  const [logo, qr, ...photos] = await Promise.all([
    load("/sun-logo.png"),
    QR.toCanvas(m.url, { width: qs, margin: 2, errorCorrectionLevel: "M", color: { dark: "#111111", light: "#ffffff" } }),
    ...m.shown.map((s) => load(s.photo)),
  ]);
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  if (cv.width !== W || cv.height !== H) throw new Error("canvas");
  const c = cv.getContext("2d");
  if (!c) throw new Error("2d");
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
  const text = (s: string, x: number, y: number, size: number, color = "#222") => {
    c.font = `400 ${pt(size)}px ${FONT}`; c.fillStyle = color; c.fillText(s, x, y);
  };
  const M = mm(12), fy = H - M - qs, gap = mm(o.dense ? 1 : 4);
  let y = M + pt(32);
  text("同じマンションの皆さまへ", M, y, 32, "#111");
  [m.until && `${m.until}に引っ越します。`, "売ったり、無料で譲ったりしています。"].filter(Boolean).forEach((l, i) => text(l as string, M, (y += pt(i ? 32 : 38)), 24));
  if (logo) c.drawImage(logo, W - M - mm(28), M, mm(28), (mm(28) * logo.naturalHeight) / logo.naturalWidth);

  const top = y + mm(8), room = fy - mm(5) - top, rows = m.shown.length / (m.cols || 1);
  const th = Math.min((W - 2 * M - gap * (m.cols - 1)) / m.cols, (room - gap * (rows - 1)) / rows), tw = th;
  const ox = M + (W - 2 * M - m.cols * tw - gap * (m.cols - 1)) / 2;
  const oy = top + (room - rows * th - gap * (rows - 1)) / 2;
  m.shown.forEach((s, i) => {
    const x = ox + (i % m.cols) * (tw + gap), t = oy + Math.floor(i / m.cols) * (th + gap), img = photos[i];
    c.save();
    c.beginPath(); c.roundRect(x, t, tw, th, mm(1.5)); c.clip();
    c.fillStyle = "#f3f3f3"; c.fillRect(x, t, tw, th);
    if (img && img.naturalWidth) cover(c, img, x, t, tw, th);
    if (o.prices) {
      const g = c.createLinearGradient(0, t + th * 0.7, 0, t + th), f = pt(20);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.5)");
      c.fillStyle = g; c.fillRect(x, t + th * 0.7, tw, th * 0.3);
      text(s.price, x + f / 2, t + th - f * 0.87, 20, "#fff");
    }
    c.restore();
  });
  c.drawImage(qr, M, fy);
  const tx = M + qs + mm(5);
  const foot = 20;
  ["QRから欲しいものを選んで、", "受け渡しの日時をそのまま予約できます。", "掲載していないものもあります。", m.url.replace(/^https?:\/\//, "")]
    .forEach((l, i) => text(l, tx, fy + pt(foot + 4) * (i + 1) + mm(2), foot));

  const jpeg: Blob = await new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("toBlob"))), "image/jpeg", 0.92));
  const { w, h } = jpegSize(new Uint8Array(await jpeg.arrayBuffer()));
  if (w !== W || h !== H) throw new Error(`poster ${w}×${h}`);
  return jpeg;
}
