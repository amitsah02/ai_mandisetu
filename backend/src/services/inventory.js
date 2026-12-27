import mongoose from "mongoose";
import { Product, Movement } from "../models/Product.js";
import { check } from "../middleware/validation.js";

export const transaction = work => mongoose.connection.transaction(work);
export const units = { kg: 1, quintal: 100, tonne: 1000 };

export function toKg(amount, unit) {
  const kg = Math.round(amount * units[unit]);
  check(kg >= 1 && kg <= 10000000 && Math.abs(amount * units[unit] - kg) < 1e-7,
    "Use a whole number of kilograms between 1 and 10 million.", 400);
  return kg;
}

const changes = {
  incoming: { incomingKg: 1 },
  receive: { incomingKg: -1, availableKg: 1 },
  add: { availableKg: 1 },
  remove: { availableKg: -1 },
  offline: { availableKg: -1, soldKg: 1 },
  reserve: { availableKg: -1, reservedKg: 1 },
  release: { availableKg: 1, reservedKg: -1 },
  sell: { reservedKg: -1, soldKg: 1 }
};

export async function move(session, product, kind, kg, orderId) {
  const filter = { _id: product._id, sellerId: product.sellerId, archived: false };
  if (kind === "reserve") {
    filter.active = true;
    filter.minKg = { $lte: kg };
  }
  const delta = {};
  for (const [field, sign] of Object.entries(changes[kind])) {
    delta[field] = kg * sign;
    filter[field] = sign < 0 ? { $gte: kg } : { $lte: Number.MAX_SAFE_INTEGER - kg };
  }
  const updated = await Product.findOneAndUpdate(filter, { $inc: delta }, { session, returnDocument: "after" });
  check(updated, "Not enough stock for this movement. Refresh the listing.");
  const { availableKg, incomingKg, reservedKg, soldKg } = updated;
  await Movement.create([{ productId: product._id, orderId, kind, kg,
    availableKg, incomingKg, reservedKg, soldKg }], { session });
  return updated;
}
