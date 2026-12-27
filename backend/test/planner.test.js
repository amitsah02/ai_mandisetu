import test from "node:test";
import assert from "node:assert/strict";
import { planLots } from "../src/services/planner.js";
import { toKg } from "../src/services/inventory.js";

const lots = [8000, 7000, 10000].map((availableKg, i) => ({
  availableKg, minKg: 1000, grade: "A", deliveryDays: 2, destination: "Gaya",
  unit: "quintal", price: 1000 + i * 100, freight: 500, businessName: "Supplier " + i
}));
const need = { kg: 20000, destination: "gaya", days: 3, grade: "a" };

test("200 quintals from three suppliers in kg", () => {
  assert.equal(toKg(20, "tonne"), toKg(200, "quintal"));
  assert.throws(() => toKg(0.1, "kg"));
  const [plan] = planLots(lots, need).plans;
  assert.deepEqual(plan.lines.map(l => l.kg), [8000, 7000, 5000]);
  assert.equal(plan.total, 218500);
});

test("stock, minimums, deadline, quality, location and budget are hard constraints", () => {
  for (const change of [{ kg: 26000 }, { kg: 500 }, { days: 1 }, { grade: "B" }, { destination: "Patna" }, { budget: 218499 }]) {
    assert.equal(planLots(lots, { ...need, ...change }).plans.length, 0);
  }
  const plan = planLots(lots, { ...need, kg: 8500 }).plans[0];
  assert.ok(plan.lines.every(l => l.kg >= 1000));
});

test("a higher goods price wins when freight is lower and alternatives are shown", () => {
  const changed = [{ ...lots[0], freight: 5000 }, ...lots.slice(1)];
  const plans = planLots(changed, { ...need, kg: 2000 }).plans;
  assert.equal(plans[0].lines[0].supplier, "Supplier 1");
  assert.ok(plans[0].total < plans[1].total);
});

test("minimum orders and the comparison limit explain different failures", () => {
  assert.match(planLots(lots, { ...need, kg: 500 }).reason, /minimum order is 1000 kg/);
  const small = Array.from({ length: 17 }, () => ({ ...lots[0], availableKg: 1000 }));
  const result = planLots(small, { ...need, kg: 17000 });
  assert.equal(result.stock, 17000);
  assert.equal(result.plans.length, 0);
  assert.match(result.reason, /16 lots/);
});

test("per-lot rounding preserves exact budgets for two and three suppliers", () => {
  for (const count of [2, 3]) {
    const offers = lots.slice(0, count).map(p => ({
      ...p, minKg: 99, availableKg: 101, price: 999.5, freight: 100
    }));
    const query = { ...need, kg: count * 100, budget: count * 1099.5 };
    const [plan] = planLots(offers, query).plans;
    assert.equal(plan?.total, query.budget);
    assert.ok(plan.lines.every(line => line.kg === 100));
    assert.equal(planLots(offers, { ...query, budget: query.budget - 0.01 }).plans.length, 0);
  }
});
