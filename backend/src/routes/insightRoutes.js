import express from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import protect from "../middleware/authMiddleware.js";
import { text } from "../middleware/validation.js";
import { Notification } from "../models/Notification.js";
import { Order, Requirement } from "../models/Order.js";
import { referencePrices } from "../services/reference.js";
import { recommend, requirement } from "../services/assistant.js";

const router = express.Router();
const limit = rateLimit({ limit: 25, windowMs: 60000, message: { success: false, code: "RATE_LIMIT" } });
const priceFilters = z.object({
  state: text.optional(), district: text.optional(), mandi: text.optional(), commodity: text.optional(),
  date: z.iso.date().optional(), page: z.coerce.number().int().min(1).max(10000).optional()
});
export const marketPrices = [limit, async (req, res) => {
  const filters = priceFilters.parse(req.query);
  if (req.path === "/prices") filters.state ??= "Bihar";
  res.set("Cache-Control", "no-store").json({ success: true, ...await referencePrices(filters) });
}];
router.get("/prices", marketPrices);
router.use(protect);
const assistantLimit = rateLimit({ limit: 25, windowMs: 60000, keyGenerator: req => String(req.user._id),
  message: { success: false, code: "RATE_LIMIT", message: "Too many requests. Please try again in a minute." } });
const question = z.strictObject({ question: z.string().trim().min(1).max(500), useGemini: z.boolean().optional() });
const manual = z.strictObject({ fields: requirement });

router.post("/assistant", assistantLimit, async (req, res) => {
  const input = (req.body?.fields === undefined ? question : manual).parse(req.body);
  const result = await recommend(req.user._id, input);
  res.set("Cache-Control", "no-store").json({ success: true, ...result });
});
router.get("/notifications", async (req, res) => {
  const notifications = await Notification.find({ userId: req.user._id }).sort("-createdAt").limit(100);
  res.json({ success: true, notifications });
});
router.patch("/notifications", async (req, res) => {
  await Notification.updateMany({ userId: req.user._id, read: false }, { $set: { read: true } });
  res.json({ success: true });
});
router.get("/summary", async (req, res) => {
  const buyerId = req.user._id;
  const orders = await Order.find({ buyerId }).select("commodity total status kg createdAt").sort("-createdAt");
  const requests = await Requirement.countDocuments({ buyerId, status: "open", deadline: { $gt: new Date() } });
  res.json({ success: true, orders, requests });
});
export default router;
