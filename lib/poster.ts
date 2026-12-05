/** Neighbor poster: pure data + PDF wrapper. Drawing lives in poster-draw.ts (client canvas). */
import { money } from "./money";

/** A4 at 300dpi. */
export const POSTER_W = 2480, POSTER_H = 3508;

export type PosterIn = {
  id: string; price: number | null; photos?: string[];
  paused?: boolean; taken?: boolean; sold?: boolean; availableAfter?: string;
};
export type PosterOpts = { dense: boolean; prices: boolean };
export type PosterModel = {
  url: string;
  until: string;
  cols: number;
  shown: { price: string; photo: string }[];
};

export function posterDate(ymd?: string) {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(ymd || "");
  return m ? `${+m[1]}月${+m[2]}日` : "";
}

/** 受付中 with a photo, cheapest first (payouts, 無料, …; 要相談 last), in complete rows: 5×4 dense, 4×4 spacious. */
export function posterModel(url: string, until: string | undefined, items: PosterIn[], today: string, o: PosterOpts): PosterModel {
  const open = items.filter((i) => i.photos?.[0] && !i.paused && !i.taken && !i.sold && !(i.availableAfter && i.availableAfter > today))
    .sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || (a.id < b.id ? -1 : 1));
  const cols = o.dense ? 5 : 4;
  const n = open.length < cols ? open.length : Math.min(open.length - (open.length % cols), cols * 4);
  return {
    url, until: posterDate(until), cols: Math.min(cols, n),
    shown: open.slice(0, n).map((i) => ({ price: i.price === 0 ? "無料" : money(i.price), photo: i.photos![0] })),
  };
}

/** One-page A4 PDF around a full-page JPEG (print at 100%). */
export function jpegPdf(jpeg: Uint8Array, w: number, h: number) {
  const enc = new TextEncoder(), chunks: Uint8Array[] = [], at: number[] = [];
  let pos = 0;
  const put = (s: string | Uint8Array) => { const b = typeof s === "string" ? enc.encode(s) : s; chunks.push(b); pos += b.length; };
  const obj = (n: number, dict: string, body?: string | Uint8Array) => {
    at[n] = pos;
    put(`${n} 0 obj\n<<${dict}${body ? `/Length ${typeof body === "string" ? enc.encode(body).length : body.length}` : ""}>>\n`);
    if (body) { put("stream\n"); put(body); put("\nendstream\n"); }
    put("endobj\n");
  };
  put("%PDF-1.4\n");
  obj(1, "/Type/Catalog/Pages 2 0 R");
  obj(2, "/Type/Pages/Kids[3 0 R]/Count 1");
  obj(3, "/Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</Im0 4 0 R>>>>/Contents 5 0 R");
  obj(4, `/Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, jpeg);
  obj(5, "", "q 595.28 0 0 841.89 0 0 cm /Im0 Do Q");
  const x = pos;
  put(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(at[n]).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`);
  const out = new Uint8Array(pos);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
