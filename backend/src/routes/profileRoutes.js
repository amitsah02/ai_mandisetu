import express from "express";
import protect from "../middleware/authMiddleware.js";

import {
    requireApprovedSeller,
    requireApprovedTransporter
} from "../middleware/capabilityMiddleware.js";

import { apply, getMyCapabilities, updateVehicle } from "../controllers/profileController.js";
import Seller from "../models/SellerProfile.js";
import Transporter from "../models/TransporterProfile.js";
import { body, phone, text, quantity, money } from "../middleware/validation.js";

const router = express.Router();
const vehicle = { vehicleNumber: text, vehicleType: text, capacityKg: quantity,
    serviceArea: text, chargePerKm: money, contactPhone: phone };

router.post("/seller/apply", protect, body({
    businessName: text, mandiLocation: text, contactPhone: phone,
    businessAddress: text, verification: text
}), apply(Seller));
router.post("/transporter/apply", protect, body(vehicle), apply(Transporter));
router.patch("/vehicle", protect, requireApprovedTransporter, body(vehicle), updateVehicle);
router.get("/me", protect, getMyCapabilities);

// Temporary permission-check endpoints
router.get(
    "/seller/access-check",
    protect,
    requireApprovedSeller,
    (req, res) => res.json({
        success: true,
        message: "Seller access granted"
    })
);

router.get(
    "/transporter/access-check",
    protect,
    requireApprovedTransporter,
    (req, res) => res.json({
        success: true,
        message: "Transporter access granted"
    })
);

export default router;
