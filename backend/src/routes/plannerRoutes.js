import express from "express";
import protect from "../middleware/authMiddleware.js";
import { body } from "../middleware/validation.js";
import { planForBuyer, plannerFields } from "../services/procurement.js";

const router = express.Router();
router.post("/", protect, body(plannerFields), async (req, res) => {
  const { planning } = await planForBuyer(req.user._id, req.body);
  res.json({ success: true, ...planning });
});
export default router;
