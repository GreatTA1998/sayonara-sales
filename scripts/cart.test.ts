import assert from "node:assert/strict";
import test from "node:test";
import { DEF_OFF } from "../lib/sale";
import { cartDiscount, cartTotal } from "../lib/store";

test("cartTotal applies the per-item まとめ買い discount everywhere", () => {
  assert.equal(cartTotal([{ price: 1000 }, { price: 500 }], 100), 1300);
  assert.equal(cartTotal([{ price: 1000 }], DEF_OFF), 900);
  assert.equal(cartDiscount(1, DEF_OFF), 100);
  assert.equal(cartDiscount(3, 100), 300);
});

test("cartTotal never goes below 0 and treats missing prices as 0", () => {
  assert.equal(cartTotal([{ price: 100 }], 100), 0);
  assert.equal(cartTotal([{ price: 50 }], 100), 0);
  assert.equal(cartTotal([{ price: null }, { price: 200 }], 100), 0);
  assert.equal(cartTotal([{ price: 1000 }], 0), 1000);
  assert.equal(cartTotal([], 100), 0);
});
