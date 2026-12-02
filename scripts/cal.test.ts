import assert from "node:assert/strict";
import { test } from "node:test";
import { shopIcs } from "../lib/cal";
import type { Claim, Store } from "../lib/store";

const claim = (o: Partial<Claim>): Claim => ({
  id: "c1", code: "ABCD", day: "2026-12-05", slot: "10:00", itemIds: ["i1", "i2"], status: "booked", createdAt: "", ...o,
});
const shop = (...claims: Claim[]): Store => ({
  address: "", claims,
  items: [{ id: "i1", name: "本棚, 白; 大", price: 1000 }, { id: "i2", name: "ランプ", price: 500 }],
});
const NOW = new Date("2026-12-02T00:00:00Z");
const ics = (...c: Claim[]) => shopIcs(shop(...c), NOW);

test("only booked pickups are listed", () => {
  const out = ics(claim({ id: "a" }), claim({ id: "b", status: "requested" }),
    claim({ id: "c", status: "cancelled" }), claim({ id: "d", status: "picked_up" }));
  assert.deepEqual(out.match(/^UID:.*$/gm), ["UID:a@sayonara.tokyo"]);
});

test("15 minutes at Tokyo time, including custom and midnight-crossing times", () => {
  const out = ics(claim({ slot: "10:37" }), claim({ id: "n", slot: "23:50", day: "2026-12-31" }));
  assert.match(out, /DTSTART:20261205T013700Z\r\nDTEND:20261205T015200Z/);
  assert.match(out, /LAST-MODIFIED:20261202T000000Z/);
  assert.match(out, /DTSTART:20261231T145000Z\r\nDTEND:20261231T150500Z/);
});

test("TEXT is escaped, CRLF, no buyer contact, lines folded to 75 octets", () => {
  const out = ics(claim({
    contact: "secret-buyer", spotName: "駅前; 北口", spotMapsUrl: "https://maps.example/?q=1,2", lineUid: "Uxyz",
  }));
  assert.ok(out.startsWith("BEGIN:VCALENDAR\r\n") && out.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(out));
  assert.ok(!/secret-buyer|Uxyz/.test(out));
  const text = out.replace(/\r\n /g, "");
  assert.match(text, /SUMMARY:引き取り コードABCD · 本棚\\, 白\\; 大 ほか1点/);
  assert.match(text, /LOCATION:駅前\\; 北口/);
  assert.match(text, /DESCRIPTION:本棚\\, 白\\; 大\\nランプ\\n駅前\\; 北口\\nhttps:\/\/maps\.example\/\?q=1\\,2/);
  for (const l of out.split("\r\n")) assert.ok(Buffer.byteLength(l) <= 75, l);
});

test("UID is stable across a reschedule, so the event moves rather than duplicates", () => {
  const uid = (o: Partial<Claim>) => ics(claim(o)).match(/^UID:.*$/m)![0];
  assert.equal(uid({}), uid({ day: "2026-12-06", slot: "14:00" }));
  assert.notEqual(ics(claim({})), ics(claim({ day: "2026-12-06", slot: "14:00" })));
});
