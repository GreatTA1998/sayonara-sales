import { jpegPdf, type PosterModel, type PosterOpts } from "./poster";

/** A4 at 300dpi. Sizes are in mm / pt so the layout reads like the printed page. */
const W = 2480, H = 3508;
const mm = (v: number) => (v * 300) / 25.4, pt = (v: number) => (v * 300) / 72;
const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic",Meiryo,sans-serif';

const load = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => ok(img);
  img.onerror = () => ok(null);
  img.src = src;
});

/** Full-page A4 JPEG: heading, photo grid (same density as the shop's 密集 view), QR. */
export async function drawPoster(m: PosterModel, o: PosterOpts): Promise<Blob> {
  const QR = await import("qrcode");
  const [logo, qr, ...photos] = await Promise.all([load("/sun-logo.png"), QR.toCanvas(m.url, { width: Math.round(mm(40)), margin: 2, errorCorrectionLevel: "M" }), ...m.shown.map((s) => load(s.photo))]);
  const cv = Object.assign(document.createElement("canvas"), { width: W, height: H }), c = cv.getContext("2d")!;
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
  const text = (s: string, x: number, y: number, size: number, color = "#222") => {
    c.font = `400 ${pt(size)}px ${FONT}`; c.fillStyle = color; c.fillText(s, x, y);
  };
  const M = mm(12), qs = qr.width, fy = H - M - qs, gap = mm(o.dense ? 1 : 4);
  let y = M + pt(26);
  text("同じマンションの皆さまへ", M, y, 26, "#111");
  [m.until && `${m.until}に引っ越します。`, "売ったり、無料で譲ったりしています。"].filter(Boolean).forEach((l, i) => text(l as string, M, (y += pt(i ? 28 : 33)), 20));
  if (logo) c.drawImage(logo, W - M - mm(22), M, mm(22), (mm(22) * logo.height) / logo.width);

  const top = y + mm(6), room = fy - mm(4) - top, rows = m.shown.length / (m.cols || 1);
  // Cover-cropped squares, scaled up to fill the space between heading and footer.
  const th = Math.min((W - 2 * M - gap * (m.cols - 1)) / m.cols, (room - gap * (rows - 1)) / rows), tw = th;
  const ox = M + (W - 2 * M - m.cols * tw - gap * (m.cols - 1)) / 2;
  m.shown.forEach((s, i) => {
    const x = ox + (i % m.cols) * (tw + gap), t = top + (room - rows * th - gap * (rows - 1)) / 2 + Math.floor(i / m.cols) * (th + gap), img = photos[i];
    c.save();
    c.beginPath(); c.roundRect(x, t, tw, th, mm(1.5)); c.clip();
    c.fillStyle = "#f3f3f3"; c.fillRect(x, t, tw, th);
    if (img) {
      const k = Math.max(tw / img.width, th / img.height), sw = tw / k, sh = th / k;
      c.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, t, tw, th);
    }
    if (o.prices) {
      // actions.life photo overlay: bottom 30%, transparent → rgba(0,0,0,.5), white text, 0.5em padding.
      const g = c.createLinearGradient(0, t + th * 0.7, 0, t + th), f = pt(18);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.5)");
      c.fillStyle = g; c.fillRect(x, t + th * 0.7, tw, th * 0.3);
      text(s.price, x + f / 2, t + th - f * 0.87, 18, "#fff");
    }
    c.restore();
  });
  c.drawImage(qr, M, fy);
  ["QRから欲しいものを選んで、", "受け渡しの日時をそのまま予約できます。", "掲載していないものもあります。", m.url.replace(/^https?:\/\//, "")]
    .forEach((l, i) => text(l, M + qs + mm(4), fy + pt(25) * (i + 1) + mm(0.5), 18));
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("toBlob"))), "image/jpeg", 0.92));
}

export async function posterPdf(jpeg: Blob) {
  return new Blob([jpegPdf(new Uint8Array(await jpeg.arrayBuffer()), W, H)], { type: "application/pdf" });
}
