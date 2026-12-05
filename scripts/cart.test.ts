import assert from "node:assert/strict";
import test from "node:test";
import { money } from "../lib/money";
import { DEF_OFF } from "../lib/sale";
import { cartDiscount, cartItems, cartTotal, priceOf } from "../lib/store";

test("cartTotal takes ¥off off each item after the first", () => {
  assert.equal(cartTotal([{ price: 500 }, { price: 100 }], 100), 500);
  assert.equal(cartTotal([{ price: 1000 }, { price: 500 }], 100), 1400);
  assert.equal(cartTotal([{ price: 1000 }], DEF_OFF), 1000);
  assert.equal(cartDiscount(1, DEF_OFF), 0);
  assert.equal(cartDiscount(2, 100), 100);
  assert.equal(cartDiscount(3, 100), 200);
});

test("cartTotal treats missing prices as 0 and can net below 0", () => {
  assert.equal(cartTotal([{ price: 100 }], 100), 100);
  assert.equal(cartTotal([{ price: 50 }, { price: 20 }], 100), -30);
  assert.equal(cartTotal([{ price: null }, { price: 200 }], 100), 100);
  assert.equal(cartTotal([{ price: 1000 }], 0), 1000);
  assert.equal(cartTotal([], 100), 0);
});

test("cartTotal nets negative prices", () => {
  assert.equal(cartTotal([{ price: -500 }], 100), -500);
  assert.equal(cartTotal([{ price: 1000 }, { price: -500 }], 0), 500);
  assert.equal(cartTotal([{ price: 1000 }, { price: -500 }], 100), 400);
});

test("money shows payouts as +¥n, never a minus", () => {
  assert.equal(money(null), "要相談");
  assert.equal(money(0), "¥0");
  assert.equal(money(1500), "¥1,500");
  assert.equal(money(-500), "+¥500");
  assert.equal(money(-1500), "+¥1,500");
  assert.equal(money(-500).includes("-"), false);
});

test("priceOf keeps negatives and rejects NaN", () => {
  assert.equal(priceOf(-500), -500);
  assert.equal(priceOf(0), 0);
  assert.equal(priceOf(""), null);
  assert.equal(priceOf(undefined), null);
  assert.equal(priceOf("nope"), null);
  assert.equal(priceOf(NaN), null);
  assert.equal(priceOf("-500"), -500);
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
