import express from "express";
import { z } from "zod";
import protect from "../middleware/authMiddleware.js";
import { requireApprovedSeller } from "../middleware/capabilityMiddleware.js";
import { body, quantity } from "../middleware/validation.js";
import { listing, catalog, inventory, createListing, editListing, adjust } from "../controllers/productController.js";

const router = express.Router();
router.get("/", catalog);
router.use(protect, requireApprovedSeller);
router.get("/mine", inventory);
router.post("/", body({ ...listing, openingKg: quantity.optional() }), createListing);
router.patch("/:id", body(z.object(listing).partial().shape), editListing);
router.delete("/:id", editListing);
router.post("/:id/stock", body({
  kg: quantity, kind: z.enum(["incoming", "receive", "offline", "add", "remove"])
}), adjust);
export default router;
