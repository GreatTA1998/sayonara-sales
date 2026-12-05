import assert from "node:assert/strict";
import { test } from "node:test";
import { linePushText, shopOwnerLineUid } from "../lib/line";
import { canonPlatform, platformLabel, PLATFORMS } from "../lib/platforms";
import { byClaimWhen, claimFields, slotTaken, slotTime, slotsOverlap } from "../lib/store";
import type { Claim } from "../lib/store";

test("custom times normalise and sort with the fixed slots", () => {
  assert.equal(slotTime("10:30"), "10:30");
  assert.equal(slotTime("9:05"), "09:05");
  assert.equal(slotTime("10:00–10:15"), "10:00");
  const rows = [{ day: "2026-12-01", slot: "14:45" }, { day: "2026-12-01", slot: "10:30" }, { day: "2026-12-01", slot: "10:00" }, { day: "2026-11-30", slot: "20:00" }];
  assert.deepEqual(rows.sort(byClaimWhen).map((r) => `${r.day} ${r.slot}`),
    ["2026-11-30 20:00", "2026-12-01 10:00", "2026-12-01 10:30", "2026-12-01 14:45"]);
});

test("overlap uses the 15-minute slot window", () => {
  assert.equal(slotsOverlap("10:00", "10:14"), true);
  assert.equal(slotsOverlap("10:00", "10:15"), false);
  assert.equal(slotsOverlap("10:30", "10:00–10:15"), false);
  assert.equal(slotsOverlap("14:45", "14:40"), true);
  assert.equal(slotsOverlap("", "10:00"), false);
  assert.equal(slotTaken(["10:30"], "10:00"), false);
  assert.equal(slotTaken(["10:10"], "10:00"), true);
  assert.equal(slotTaken(["14:00"], "14:00"), true);
});

test("LINE push shows a single HH:mm for custom and legacy slots", () => {
  assert.match(linePushText("reschedule", { day: "12/1", slot: "10:30" }), /12\/1 10:30/);
  assert.match(linePushText("confirm", { day: "12/1", slot: "10:00–10:15", code: "ABCD" }), /12\/1 10:00\n/);
  assert.match(linePushText("confirm", { day: "12/1", slot: "9:05", code: "ABCD" }), /12\/1 09:05/);
});

test("owner request push names the buyer, items, time and admin URL", () => {
  const text = linePushText("request", {
    buyer: "みるく", items: ["本棚", "ランプ", "椅子"], day: "11月30日（月）", slot: "20:00",
    url: "https://beta.sayonara.tokyo/s/elton/admin",
  });
  assert.match(text, /新しい引き取り依頼/);
  assert.match(text, /みるく · 本棚 ほか2点/);
  assert.match(text, /11月30日（月） 20:00/);
  assert.match(text, /https:\/\/beta\.sayonara\.tokyo\/s\/elton\/admin/);
  const one = linePushText("request", { buyer: "A", items: ["机"], day: "12/1", slot: "10:30" });
  assert.match(one, /A · 机/);
  assert.doesNotMatch(one, /ほか/);
});

test("shopOwnerLineUid is empty for an invalid shop id (no network)", async () => {
  assert.equal(await shopOwnerLineUid(""), "");
  assert.equal(await shopOwnerLineUid("not-a-shop"), "");
});

test("owner request push includes an optional 備考", () => {
  const text = linePushText("request", {
    buyer: "みるく", items: ["机"], day: "12/1", slot: "10:00", note: "インターホンが壊れています",
  });
  assert.match(text, /備考：インターホンが壊れています/);
  const bare = linePushText("request", { buyer: "A", items: ["机"], day: "12/1", slot: "10:00" });
  assert.doesNotMatch(bare, /備考/);
});

test("craigslist is an email alias; tabs are facebook, line, email, jimoty, other", () => {
  assert.equal(canonPlatform("craigslist"), "email");
  assert.equal(canonPlatform("email"), "email");
  assert.deepEqual(PLATFORMS, ["facebook", "line", "email", "jimoty", "other"]);
  assert.equal(platformLabel("craigslist", "ja"), "メール");
  assert.equal(platformLabel("email", "en"), "Email");
  assert.equal(platformLabel("other", "ja"), "その他");
});

test("claimFields persists a buyer note", () => {
  const c: Claim = {
    id: "c1", code: "ABCD", day: "2026-12-06", slot: "14:00", itemIds: ["i1"],
    contact: "a@example.com", contactMethod: "email", buyerNote: "18時以降に",
    status: "requested", createdAt: "2026-12-05T00:00:00Z",
  };
  assert.equal(claimFields(c).buyerNote, "18時以降に");
  const empty = { ...c, buyerNote: undefined };
  assert.equal("buyerNote" in claimFields(empty), false);
});
