import assert from "node:assert/strict";
import test from "node:test";
import { DEF_OFF } from "../lib/sale";
import { cartDiscount, cartItems, cartTotal } from "../lib/store";

test("cartTotal takes ¥off off each item after the first", () => {
  assert.equal(cartTotal([{ price: 500 }, { price: 100 }], 100), 500);
  assert.equal(cartTotal([{ price: 1000 }, { price: 500 }], 100), 1400);
  assert.equal(cartTotal([{ price: 1000 }], DEF_OFF), 1000);
  assert.equal(cartDiscount(1, DEF_OFF), 0);
  assert.equal(cartDiscount(2, 100), 100);
  assert.equal(cartDiscount(3, 100), 200);
});

test("cartTotal never goes below 0 and treats missing prices as 0", () => {
  assert.equal(cartTotal([{ price: 100 }], 100), 100);
  assert.equal(cartTotal([{ price: 50 }, { price: 20 }], 100), 0);
  assert.equal(cartTotal([{ price: null }, { price: 200 }], 100), 100);
  assert.equal(cartTotal([{ price: 1000 }], 0), 1000);
  assert.equal(cartTotal([], 100), 0);
});

test("cartItems keeps only listed, unreserved picks", () => {
  const items = [
    { id: "a" },
    { id: "b", taken: true },
    { id: "c", taken: true, sold: true },
  ];
  const picked = new Set(["a", "b", "c", "gone"]);
  assert.deepEqual(cartItems(items, picked).map((i) => i.id), ["a"]);
  assert.deepEqual(cartItems(items, new Set(["gone", "b"])).map((i) => i.id), []);
});
