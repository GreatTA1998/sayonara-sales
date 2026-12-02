import assert from "node:assert/strict";
import { test } from "node:test";
import { pickups, shopIcs } from "../lib/cal";
import { applyEvents, eventId, gcalOn, seal, unseal, type Google } from "../lib/gcal";
import type { Claim, Store } from "../lib/store";

const claim = (o: Partial<Claim>): Claim => ({
  id: "c0fmrjp", code: "ABCD", day: "2026-12-03", slot: "14:00", itemIds: ["i1", "i2"], contact: "いりねこ", status: "booked", createdAt: "", ...o,
});
const store = (...claims: Claim[]): Store => ({
  address: "", claims, items: [{ id: "i1", name: "本棚", price: 1000 }, { id: "i2", name: "ランプ", price: 500 }],
});

/** Tiny in-memory Google Calendar: records calls, 409s on re-inserting a known id. */
function fake(initial: Record<string, unknown>[] = []) {
  const events = new Map(initial.map((e) => [String(e.id), e]));
  const gone = new Set<string>();
  const calls: string[] = [];
  const g: Google = async (method, path, json) => {
    const id = path.split("/events/")[1];
    calls.push(`${method} ${id || "list"}`);
    if (method === "GET") return { status: path.includes("calendars/gone") ? 404 : 200, data: { items: [...events.values()] } };
    const b = json as Record<string, unknown>;
    if (method === "POST") { if (events.has(String(b.id)) || gone.has(String(b.id))) return { status: 409, data: {} }; events.set(String(b.id), b); return { status: 200, data: {} }; }
    if (method === "PUT") { events.set(id, b); gone.delete(id); return { status: 200, data: {} }; }
    events.delete(id); gone.add(id); return { status: 204, data: {} };
  };
  return { g, events, calls, gone };
}

test("flag is off until all three env vars exist", () => {
  const keep = { ...process.env };
  for (const k of ["GCAL_CLIENT_ID", "GCAL_CLIENT_SECRET", "GCAL_TOKEN_KEY"]) delete process.env[k];
  assert.equal(gcalOn(), false);
  process.env.GCAL_CLIENT_ID = "a"; process.env.GCAL_CLIENT_SECRET = "b";
  assert.equal(gcalOn(), false);
  process.env.GCAL_TOKEN_KEY = "c";
  assert.equal(gcalOn(), true);
  Object.assign(process.env, keep);
});

test("refresh token is sealed with AES-GCM and round-trips; a wrong key fails", async () => {
  process.env.GCAL_TOKEN_KEY = "k1-" + "x".repeat(30);
  const blob = await seal("1//refresh-token");
  assert.ok(!blob.includes("refresh"));
  assert.notEqual(blob, await seal("1//refresh-token"));
  assert.equal(await unseal(blob), "1//refresh-token");
  process.env.GCAL_TOKEN_KEY = "k2-" + "y".repeat(30);
  await assert.rejects(unseal(blob));
});

test("event ids are deterministic, unique and base32hex (a–v, 0–9)", () => {
  assert.equal(eventId("c0fmrjp"), eventId("c0fmrjp"));
  assert.notEqual(eventId("c0fmrjp"), eventId("c0fmrjq"));
  assert.match(eventId("c0fmrjp"), /^sayo[0-9a-v]{5,}$/);
  assert.match(eventId("zzzzzzzzz"), /^sayo[0-9a-v]+$/);
});

test("same title and description as the ICS feed", () => {
  const s = store(claim({ spotName: "目黒駅", spotMapsUrl: "https://maps.app.goo.gl/x" }));
  const [p] = pickups(s);
  assert.equal(p.title, "いりねこ · 2点");
  assert.equal(p.description, ["本棚", "ランプ", "目黒駅", "https://maps.app.goo.gl/x"].join("\n"));
  assert.match(shopIcs(s), /SUMMARY:いりねこ · 2点/);
});

test("insert, then no-op, then update, then delete when no longer booked", async () => {
  const f = fake();
  const want = pickups(store(claim({}), claim({ id: "c2", slot: "10:00" })));
  assert.equal(await applyEvents(f.g, "cal", want), "ok");
  assert.equal(f.events.size, 2);
  const e = f.events.get(eventId("c0fmrjp")) as { start: { dateTime: string }; summary: string };
  assert.equal(e.start.dateTime, "2026-12-03T14:00:00+09:00");
  assert.equal(e.summary, "いりねこ · 2点");

  f.calls.length = 0;
  await applyEvents(f.g, "cal", want);
  assert.deepEqual(f.calls, ["GET list"]);

  f.calls.length = 0;
  await applyEvents(f.g, "cal", pickups(store(claim({ slot: "15:30" }), claim({ id: "c2", slot: "10:00" }))));
  assert.deepEqual(f.calls, ["GET list", `PUT ${eventId("c0fmrjp")}`]);
  assert.equal((f.events.get(eventId("c0fmrjp")) as { start: { dateTime: string } }).start.dateTime, "2026-12-03T15:30:00+09:00");

  await applyEvents(f.g, "cal", pickups(store(claim({ status: "cancelled" }), claim({ id: "c2", slot: "10:00" }))));
  assert.deepEqual([...f.events.keys()], [eventId("c2")]);
});

test("a deleted event id is revived (409 → PUT), and foreign events are left alone", async () => {
  const f = fake([{ id: "mine-not-ours", summary: "other" }]);
  const want = pickups(store(claim({})));
  await applyEvents(f.g, "cal", want);
  await applyEvents(f.g, "cal", []);
  assert.ok(f.gone.has(eventId("c0fmrjp")));
  await applyEvents(f.g, "cal", want);
  assert.ok(f.events.has(eventId("c0fmrjp")));
  assert.ok(f.events.has("mine-not-ours"));
});

test("a calendar the seller deleted reports gone", async () => {
  assert.equal(await applyEvents(fake().g, "gone", pickups(store(claim({})))), "gone");
});
