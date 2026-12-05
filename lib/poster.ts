/** Neighbor poster: pure data + PDF wrapper. Drawing lives in poster-draw.ts (client canvas). */
import { money } from "./money";

export type PosterIn = {
  id: string; name: string; price: number | null; photos?: string[];
  paused?: boolean; taken?: boolean; sold?: boolean; availableAfter?: string;
};
export type PosterModel = {
  url: string;
  /** Last 受け渡し day as "12/8", or "" when the shop has no date. */
  until: string;
  shown: { name: string; price: string; photo: string }[];
  /** 受付中 items not on the poster. */
  more: number;
};

export const POSTER_PHOTOS = 4;

export const posterPrice = (p: number | null) => (p === 0 ? "無料" : money(p));

export function posterDate(ymd?: string) {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(ymd || "");
  return m ? `${+m[1]}/${+m[2]}` : "";
}

/** 受付中 only. The strongest (highest price) with a photo fill the poster; the rest become ほか N点. */
export function posterModel(url: string, until: string | undefined, items: PosterIn[], today: string): PosterModel {
  const open = items.filter((i) => !i.paused && !i.taken && !i.sold && !(i.availableAfter && i.availableAfter > today));
  const top = open.filter((i) => i.photos?.[0])
    .sort((a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity) || (a.id < b.id ? -1 : 1))
    .slice(0, POSTER_PHOTOS);
  return {
    url, until: posterDate(until), more: open.length - top.length,
    shown: top.map((i) => ({ name: i.name.trim() || "無題", price: posterPrice(i.price), photo: i.photos![0] })),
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
