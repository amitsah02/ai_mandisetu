import express from "express";
import { z } from "zod";
import protect from "../middleware/authMiddleware.js";
import { requireAdmin } from "../middleware/capabilityMiddleware.js";
import { reviewApplication, overview, changeAccess, products, orders, shipments } from "../controllers/adminController.js";
import { body } from "../middleware/validation.js";

const router = express.Router();
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
}, protect, requireAdmin);
router.get("/overview", overview);
router.get("/products", products);
router.get("/orders", orders);
router.get("/shipments", shipments);
router.patch("/users/:id", body({ isActive: z.boolean() }, { strict: true }), changeAccess);
router.patch("/applications/:type/:id", body({
  status: z.enum(["approved", "rejected", "suspended"]),
  expectedStatus: z.enum(["pending", "approved", "rejected", "suspended"]).optional()
}, { strict: true }), reviewApplication);
export default router;
