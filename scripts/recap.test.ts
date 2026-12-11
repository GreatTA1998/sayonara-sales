import assert from "node:assert/strict";
import { recapStats } from "../lib/recap";

const items = [
  { id: "a", price: 1000, claimId: "c1" },
  { id: "b", price: null, claimId: "c1" },
  { id: "c", price: 500, claimId: "c2" },
  { id: "d", price: 200 },
];
const claims = [
  { id: "c1", status: "picked_up", itemIds: ["a", "b"], contact: "alice" },
  { id: "c2", status: "booked", itemIds: ["c"], contact: "bob" },
  { id: "c3", status: "requested", itemIds: ["d"], contact: "alice" },
  { id: "c4", status: "cancelled", itemIds: ["d"], contact: "carol" },
];

const s = recapStats(items, claims);
assert.equal(s.people, 2); // alice + bob; carol cancelled
assert.equal(s.avgItems, 1.3); // (2+1+1)/3
assert.equal(s.soldYen, 1000); // a=1000, b unset→0; c booked not sold
assert.equal(s.soldN, 2);
assert.equal(s.totalN, 4);

const empty = recapStats([], []);
assert.deepEqual(empty, { people: 0, avgItems: 0, soldYen: 0, soldN: 0, totalN: 0 });

console.log("recap.test.ts ok");
