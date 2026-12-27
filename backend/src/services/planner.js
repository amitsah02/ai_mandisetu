import { units } from "./inventory.js";
import { goodsCost, same } from "./orders.js";

const paise = (lot, kg) => Math.round(goodsCost(lot.price, lot.unit, kg) * 100);
const paisePerKg = lot => Math.round(lot.price * 100) / units[lot.unit];

// A shift from a cheaper lot can save at most one paisa through checkout rounding.
function cheaperSplit(a, b, x, y, cache) {
  const cycle = Math.max(units[a.unit], units[b.unit]);
  const limit = Math.min(x - a.minKg, b.availableKg - y, cycle - 1);
  if (!limit) return 0;
  const before = paise(a, x) + paise(b, y);
  if (before <= paisePerKg(a) * x + paisePerKg(b) * y) return 0;

  // Many supplier combinations share the same two quantities and prices.
  const key = [a.price, a.unit, x, b.price, b.unit, y, limit].join(",");
  if (cache.has(key)) return cache.get(key);
  let shift = 0;
  for (let kg = 1; kg <= limit; kg++) {
    const left = paise(a, x - kg);
    const right = paise(b, y + kg);
    if (left > 0 && right > 0 && left + right < before) {
      shift = kg;
      break;
    }
  }
  cache.set(key, shift);
  return shift;
}

function allocate(lots, remaining, cache) {
  const amounts = lots.map(p => {
    const extra = Math.min(remaining, p.availableKg - p.minKg);
    remaining -= extra;
    return p.minKg + extra;
  });

  for (let i = 0; i < lots.length; i++) {
    const a = lots[i];
    for (let j = i + 1; j < lots.length && amounts[i] > a.minKg; j++) {
      const b = lots[j];
      if (Math.ceil(paisePerKg(a)) <= Math.floor(paisePerKg(b))) break;
      const shift = cheaperSplit(a, b, amounts[i], amounts[j], cache);
      amounts[i] -= shift;
      amounts[j] += shift;
    }
  }
  return amounts;
}

export function planLots(lots, { kg, grade, destination, budget, days }) {
  const matching = lots.filter(p => (!grade || same(p.grade, grade)) && same(p.destination, destination)
    && p.deliveryDays <= days && p.availableKg >= p.minKg);
  const eligible = matching.filter(p => p.minKg <= kg);
  if (matching.length && !eligible.length) {
    const minimum = matching.reduce((n, p) => Math.min(n, p.minKg), Infinity);
    return { plans: [], stock: 0, reason: "The smallest available minimum order is " + minimum + " kg." };
  }
  const stock = eligible.reduce((n, p) => n + p.availableKg, 0);
  if (stock < kg) return { plans: [], reason: "Only " + stock + " kg meets these filters.", stock };

  const effective = p => paisePerKg(p) / 100 + p.freight / Math.min(p.availableKg, kg);
  const limited = eligible.length > 16;
  const cheapest = [...eligible].sort((a, b) => effective(a) - effective(b));
  const largest = [...eligible].sort((a, b) => b.availableKg - a.availableKg);
  const pool = [...new Set([...cheapest.slice(0, 12), ...largest])].slice(0, 16);
  pool.sort((a, b) => paisePerKg(a) - paisePerKg(b));
  const best = [];
  const cache = new Map();

  // Every selected lot pays its freight once. Fill minimums before buying extra from cheaper lots.
  function evaluate(selected, minimum) {
    const amounts = allocate(selected, kg - minimum, cache);
    let goods = 0, freight = 0;
    const lines = [];
    for (const [i, p] of selected.entries()) {
      const amount = amounts[i];
      const cost = paise(p, amount);
      if (cost <= 0) return;
      goods += cost;
      freight += Math.round(p.freight * 100);
      lines.push({ productId: p._id, kg: amount, price: p.price, unit: p.unit,
        goods: cost / 100, freight: p.freight, version: p.updatedAt, supplier: p.businessName,
        mandi: p.mandi, deliveryDays: p.deliveryDays, grade: p.grade, variety: p.variety });
    }
    best.push({ lines, goods: goods / 100, freight: freight / 100, total: (goods + freight) / 100 });
    best.sort((a, b) => a.total - b.total || a.lines.length - b.lines.length);
    if (best.length > 3) best.pop();
  }

  function search(start, selected, minimum, capacity) {
    if (capacity >= kg) evaluate(selected, minimum);
    for (let i = start; i < pool.length; i++) {
      const item = pool[i];
      if (minimum + item.minKg > kg) continue;
      selected.push(item);
      search(i + 1, selected, minimum + item.minKg, capacity + item.availableKg);
      selected.pop();
    }
  }
  search(0, [], 0, 0);
  const plans = best.filter(p => !budget || p.total <= budget);
  const reason = limited && !best.length ? "No full plan was found in the 16 lots compared."
    : !best.length ? "No combination fits the minimum order sizes."
    : !plans.length ? "The lowest estimate is ₹" + best[0].total + ", above your budget."
    : "Full quantity within the delivery window. Ranked by goods plus one freight charge per lot.";
  return { plans, reason, stock, limited };
}
