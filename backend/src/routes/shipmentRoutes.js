import express from "express";
import { z } from "zod";
import protect from "../middleware/authMiddleware.js";
import { requireApprovedTransporter } from "../middleware/capabilityMiddleware.js";
import { body, id, quantity } from "../middleware/validation.js";
import { requestShipment, deliveries, listShipments, quote, quoteAmount, updateShipment } from "../controllers/shipmentController.js";

const router = express.Router();
router.use(protect);
router.get("/", listShipments);
router.post("/", body({ orderId: id }), requestShipment);
router.patch("/:id", body({ status: z.enum(["assigned", "cancelled"]), quoteId: id.optional() }), updateShipment);
router.get("/deliveries", requireApprovedTransporter, deliveries);
router.post("/:id/quotes", requireApprovedTransporter, body({ amount: quoteAmount, hours: quantity }), quote);
router.patch("/:id/progress", requireApprovedTransporter,
  body({ status: z.enum(["picked_up", "in_transit", "delivered"]) }), updateShipment);
export default router;
