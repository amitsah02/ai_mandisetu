import Bid from "../models/Bid.js";
import { submitBid, opportunities, accept } from "../controllers/bidController.js";
import express from "express";
import { z } from "zod";
import protect from "../middleware/authMiddleware.js";
import { requireApprovedSeller } from "../middleware/capabilityMiddleware.js";
import { body, text, money, id, quantity, phone } from "../middleware/validation.js";
import { Order, Requirement } from "../models/Order.js";
import { changeOrder, checkout, createRequirement, cancelRequirement } from "../controllers/orderController.js";

const router = express.Router();
const unit = z.enum(["kg", "quintal", "tonne"]);
export const contact = { phone, address: text, destination: text, save: z.boolean().optional() };
router.use(protect);
router.get("/", async (req, res) => {
  const orders = await Order.find({ buyerId: req.user._id }).sort("-createdAt");
  res.json({ success: true, orders, delivery: req.user.delivery });
});
router.get("/sales", requireApprovedSeller, async (req, res) => {
  const orders = await Order.find({ sellerId: req.user._id }).sort("-createdAt");
  res.json({ success: true, orders });
});
router.post("/", body({ ...contact, lines: z.array(z.object({
  productId: id, kg: quantity, price: money, unit, freight: money.or(z.literal(0)), version: text
})).min(1).max(20) }), checkout);
router.patch("/:id", body({ status: z.enum(["confirmed", "cancelled", "dispatched", "delivered"]) }), changeOrder);
router.get("/requirements", async (req, res) => {
  const requirements = await Requirement.find({ buyerId: req.user._id }).sort("-createdAt");
  const bids = await Bid.find({ requirementId: { $in: requirements.map(r => r._id) } });
  res.json({ success: true, requirements, bids, delivery: req.user.delivery });
});
router.post("/requirements", body({ commodity: text, grade: text, destination: text, amount: z.number().positive(),
  unit, budget: money.optional(), deadline: z.iso.datetime().transform(s => new Date(s)),
  deliverBy: z.iso.datetime().transform(s => new Date(s)) }), createRequirement);
router.delete("/requirements/:id", cancelRequirement);
router.get("/opportunities", requireApprovedSeller, opportunities);
router.post("/requirements/:id/bids", requireApprovedSeller, body({
  productId: id, kg: quantity, price: money, freight: money.or(z.literal(0)), deliveryDays: quantity
}), submitBid);
router.post("/requirements/:id/accept", body({
  ...contact, offers: z.array(z.object({ bidId: id, kg: quantity })).min(1).max(30)
}), accept);
export default router;
