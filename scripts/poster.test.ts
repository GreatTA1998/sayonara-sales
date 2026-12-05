import assert from "node:assert/strict";
import { jpegPdf, posterDate, posterModel, posterPrice } from "../lib/poster";

const it = (id: string, price: number | null, extra: object = {}) => ({ id, name: `品${id}`, price, photos: [`p${id}`], ...extra });

// 受付中 only; photos required; strongest first; ほか counts every other 受付中 item (even without photos)
const items = [
  it("a", 100), it("b", 4000), it("c", 0), it("d", 2000), it("e", 1500), it("f", 1000),
  it("g", 9999, { paused: true }), it("h", 9999, { taken: true }), it("i", 9999, { sold: true }),
  it("j", 9999, { availableAfter: "2026-12-09" }), { id: "k", name: "写真なし", price: 5000 },
];
const m = posterModel("https://sayonara.tokyo/s/x", "2026-12-08", items, "2026-12-04");
assert.deepEqual(m.shown.map((s) => s.photo), ["pb", "pd", "pe", "pf"]);
assert.equal(m.more, 7 - 4); // a, b, c, d, e, f, k open → 7
assert.equal(m.until, "12/8");
assert.equal(posterModel("u", undefined, [], "2026-12-04").until, "");
assert.equal(posterModel("u", "", [it("a", 1)], "2026-12-04").more, 0);
assert.equal(posterModel("u", "", [{ id: "z", name: "  ", price: 1, photos: ["p"] }], "2026-12-04").shown[0].name, "無題");

assert.equal(posterPrice(0), "無料");
assert.equal(posterPrice(1500), "¥1,500");
assert.equal(posterPrice(null), "要相談");
assert.equal(posterPrice(-500), "+¥500");

// Highest price first; 要相談 sorts below any number, including negatives
const ranked = posterModel("u", "", [it("n", -500), { id: "u", name: "未定", price: null, photos: ["pu"] }, it("z", 3000)], "2026-12-04");
assert.deepEqual(ranked.shown.map((x) => x.photo), ["pz", "pn", "pu"]);
assert.deepEqual(ranked.shown.map((x) => x.price), ["¥3,000", "+¥500", "要相談"]);
assert.equal(posterDate("2026-01-05"), "1/5");
assert.equal(posterDate("nope"), "");

// PDF: header, one page, A4, valid xref offsets
const jpg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
const pdf = jpegPdf(jpg, 2480, 3508);
const s = Buffer.from(pdf).toString("latin1");
assert.ok(s.startsWith("%PDF-1.4") && s.trimEnd().endsWith("%%EOF"));
assert.ok(s.includes("/MediaBox[0 0 595.28 841.89]") && s.includes("/Count 1") && s.includes("/Width 2480/Height 3508"));
const xr = s.indexOf("xref\n");
assert.equal(Number(/startxref\n(\d+)/.exec(s)![1]), xr);
[...s.slice(xr).matchAll(/(\d{10}) 00000 n /g)].forEach((mm, i) => assert.equal(s.slice(+mm[1]).startsWith(`${i + 1} 0 obj`), true));
console.log("poster tests ok");
