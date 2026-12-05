import assert from "node:assert/strict";
import { jpegPdf, POSTER_H, POSTER_W, type PosterIn, posterDate, posterModel } from "../lib/poster";
import { jpegSize } from "../lib/poster-draw";

const it = (id: string, price: number | null, extra: object = {}) => ({ id, price, photos: [`p${id}`], ...extra });
const pick = (items: PosterIn[], dense: boolean) => posterModel("u", "2026-12-08", items, "2026-12-04", { dense, prices: true });

// 受付中 with a photo only, cheapest first (payouts, 無料, ascending, 要相談 last)
const items: PosterIn[] = [
  it("a", 100), it("b", 4000), it("c", 0), it("d", 2000), it("e", 1500), it("f", 1000), it("n", -500), it("u", null),
  it("g", 9999, { paused: true }), it("h", 9999, { taken: true }), it("i", 9999, { sold: true }),
  it("j", 9999, { availableAfter: "2026-12-09" }), { id: "k", price: 1, photos: [] }, { id: "l", price: 1 },
];
const m = pick(items, false); // 8 open → two spacious rows of 4
assert.deepEqual(m.shown.map((s) => s.photo), ["pn", "pc", "pa", "pf", "pe", "pd", "pb", "pu"]);
assert.deepEqual(m.shown.map((s) => s.price), ["+¥500", "無料", "¥100", "¥1,000", "¥1,500", "¥2,000", "¥4,000", "要相談"]);
assert.deepEqual([m.cols, m.until, pick(items, true).shown.length], [4, "12月8日", 5]); // dense: one complete row of 5

// Complete rows only, capped at 4 rows
const many = Array.from({ length: 30 }, (_, k) => it(String(k).padStart(2, "0"), k + 1));
assert.deepEqual([pick(many, true).shown.length, pick(many, false).shown.length, pick(many.slice(0, 13), true).shown.length], [20, 16, 10]);
assert.equal(pick(many.slice(0, 3), true).cols, 3); // fewer than a row: one row of what exists
assert.equal(pick([], true).shown.length, 0);
assert.deepEqual([posterDate("2026-01-05"), posterDate("nope"), posterModel("u", undefined, [], "", { dense: true, prices: false }).until], ["1月5日", "", ""]);

// PDF: header, one page, A4, valid xref offsets
const jpg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
const pdf = jpegPdf(jpg, POSTER_W, POSTER_H);
assert.deepEqual([POSTER_W, POSTER_H], [2480, 3508]);
// Minimal SOF0 JPEG 2480×3508 — the same check drawPoster runs on the blob.
const sof = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x0d, 0xb4, 0x09, 0xb0, 0x03, 0x01, 0x22, 0x00, 0xff, 0xd9]);
assert.deepEqual(jpegSize(sof), { w: 2480, h: 3508 });
assert.deepEqual(jpegSize(jpg), { w: 0, h: 0 });
const s = Buffer.from(pdf).toString("latin1");
assert.ok(s.startsWith("%PDF-1.4") && s.trimEnd().endsWith("%%EOF"));
assert.ok(s.includes("/MediaBox[0 0 595.28 841.89]") && s.includes("/Count 1") && s.includes(`/Width ${POSTER_W}/Height ${POSTER_H}`));
const xr = s.indexOf("xref\n");
assert.equal(Number(/startxref\n(\d+)/.exec(s)![1]), xr);
[...s.slice(xr).matchAll(/(\d{10}) 00000 n /g)].forEach((mm, i) => assert.equal(s.slice(+mm[1]).startsWith(`${i + 1} 0 obj`), true));
console.log("poster tests ok");
