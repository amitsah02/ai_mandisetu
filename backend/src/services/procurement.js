import { z } from "zod";
import { money, quantity, text } from "../middleware/validation.js";
import { approvedSuppliers } from "../controllers/productController.js";
import { Product } from "../models/Product.js";
import { toKg } from "./inventory.js";
import { planLots } from "./planner.js";
import { indiaDate } from "./priceFeed.js";
import { plannerReferences } from "./reference.js";

export const plannerFields = {
  commodity: text, grade: text.optional(), destination: text, amount: z.number().positive(),
  unit: z.enum(["kg", "quintal", "tonne"]), budget: money.optional(), days: quantity.max(365)
};

export async function planForBuyer(buyerId, input) {
  const { commodity, amount, unit, destination } = input;
  const kg = toKg(amount, unit);
  const lots = await Product.find({
    commodity: commodity.toLowerCase(), active: true, archived: false,
    sellerId: { $in: await approvedSuppliers(), $ne: buyerId }
  }).select("businessName mandi grade variety availableKg minKg price unit freight destination deliveryDays updatedAt")
    .sort("_id").lean();
  const result = planLots(lots, { ...input, kg });
  const today = indiaDate();
  const references = await plannerReferences(result.plans, commodity, today).catch(() => ({}));
  return { planning: { kg, destination, ...result, today, references }, lots };
}
