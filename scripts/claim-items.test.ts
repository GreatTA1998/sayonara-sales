import assert from "node:assert/strict";
import { claimAddBlock, claimAddHard, claimDayTally, claimRowThumbs, claimSoon, groupClaimsByDay, hasExactName, holderStatus, itemInitial, searchItems } from "../lib/store";

const claim = { id: "c1", day: "2026-12-01", itemIds: ["a"] };
assert.equal(claimAddBlock({ id: "a" }, claim, ""), "追加済み");
assert.equal(claimAddBlock({ id: "b", paused: true }, claim, ""), "一時停止中");
assert.equal(claimAddBlock({ id: "b", claimId: "c2" }, claim, "booked"), "取引中");
assert.equal(claimAddBlock({ id: "b", claimId: "c2" }, claim, "requested"), "取引中");
assert.equal(claimAddBlock({ id: "b", claimId: "c2" }, claim, "picked_up"), "取引中");
// stale pointer to cancelled / missing claim does not hold the item
assert.equal(claimAddBlock({ id: "b", claimId: "c2" }, claim, "cancelled"), null);
assert.equal(claimAddBlock({ id: "b", claimId: "c2" }, claim, ""), null);
assert.equal(claimAddBlock({ id: "b", claimId: null }, claim, ""), null);
assert.ok(claimAddBlock({ id: "b", availableAfter: "2026-12-10" }, claim, "")?.endsWith("以降"));
assert.equal(claimAddBlock({ id: "b", availableAfter: "2026-12-01" }, claim, ""), null);

assert.equal(holderStatus({ claims: [{ id: "c2", status: "booked" } as never] }, { claimId: "c2" }), "booked");
assert.equal(holderStatus({ claims: [] }, { claimId: "c2" }), "");

const items = [{ name: "ダイニングチェア" }, { name: "本棚 木製", note: "Ikea" }, { name: "ＴＶ台" }];
assert.equal(searchItems(items, "").length, 0);
assert.deepEqual(searchItems(items, "本棚").map((i) => i.name), ["本棚 木製"]);
assert.deepEqual(searchItems(items, "ikea 木製").map((i) => i.name), ["本棚 木製"]);
assert.deepEqual(searchItems(items, "tv").map((i) => i.name), ["ＴＶ台"]);
assert.equal(hasExactName(items, "本棚"), false);
assert.equal(hasExactName(items, "本棚 木製"), true);
assert.equal(hasExactName(items, "ＴＶ台"), true);
assert.equal(hasExactName(items, "tv台"), true);
// Owner override: 取引中 / paused / early stay soft blocks; only this-request and sold items are hard.
assert.equal(claimAddHard({ id: "a" }, claim, ""), "追加済み");
assert.equal(claimAddHard({ id: "b", claimId: "c2" }, claim, "picked_up"), "受付終了");
assert.equal(claimAddHard({ id: "b", claimId: "c2" }, claim, "booked"), null);
assert.equal(claimAddHard({ id: "b", claimId: "c2" }, claim, "requested"), null);
assert.equal(claimAddHard({ id: "b" }, claim, ""), null);
assert.equal(claimAddHard({ id: "b", claimId: "c1" }, { id: "c1", itemIds: [] }, "picked_up"), null);

assert.equal(itemInitial("Sunshine Alarm Clock"), "S");
assert.equal(itemInitial("ニトリ ファブリックスタッキングスツール"), "ニ");
assert.equal(itemInitial("  "), "・");
assert.equal(itemInitial(""), "・");
const eight = [
  { id: "1", name: "スツール", photos: ["a.jpg"] },
  { id: "2", name: "炊飯器", photos: ["b.jpg"] },
  { id: "3", name: "毛布", photos: ["c.jpg"] },
  { id: "4", name: "マウス", photos: ["d.jpg"] },
  { id: "5", name: "デスク", photos: ["e.jpg"] },
  { id: "6", name: "本棚", photos: ["f.jpg"] },
  { id: "7", name: "ぬいぐるみ", photos: ["g.jpg"] },
  { id: "8", name: "Sunshine Alarm Clock" },
];
const row = claimRowThumbs(eight);
assert.equal(row.shown.length, 6);
assert.equal(row.more, 2);
assert.equal(row.shown[0].src, "a.jpg");
assert.equal(row.shown[5].src, "f.jpg");
const last = claimRowThumbs(eight).more; // 本棚 is 6th; +2 is ぬいぐるみ + Sunshine
assert.deepEqual(claimRowThumbs([eight[7]]).shown[0], { id: "8", src: "", initial: "S" });
assert.equal(claimRowThumbs(eight.slice(0, 3)).more, 0);
assert.equal(claimRowThumbs([]).shown.length, 0);


assert.equal(claimSoon("2026-11-30", "2026-11-30"), "今日");
assert.equal(claimSoon("2026-12-01", "2026-11-30"), "明日");
assert.equal(claimSoon("2026-12-03", "2026-11-30"), "あと3日");
assert.equal(claimSoon("2026-12-04", "2026-11-30"), "");
assert.equal(claimSoon("2026-11-29", "2026-11-30"), "");
assert.equal(claimDayTally(2, 5), "残り2件");
assert.equal(claimDayTally(5, 5), "残り5件");
assert.equal(claimDayTally(0, 3), "3件");
const grouped = groupClaimsByDay([
  { day: "2026-11-30", status: "picked_up", id: "a" },
  { day: "2026-11-30", status: "picked_up", id: "b" },
  { day: "2026-11-30", status: "booked", id: "c" },
  { day: "2026-11-30", status: "booked", id: "d" },
  { day: "2026-11-30", status: "booked", id: "e" },
  { day: "2026-12-01", status: "booked", id: "f" },
]);
assert.equal(grouped.length, 2);
assert.equal(grouped[0].day, "2026-11-30");
assert.equal(grouped[0].claims.length, 5);
assert.equal(grouped[0].left, 3);
assert.equal(claimDayTally(grouped[0].left, grouped[0].claims.length), "残り3件");
assert.equal(grouped[1].day, "2026-12-01");
assert.equal(grouped[1].left, 1);
assert.equal(groupClaimsByDay([]).length, 0);

console.log("claim-items ok");


