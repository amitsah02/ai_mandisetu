import { notify } from "../models/Notification.js";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { z } from "zod";
import Shipment from "../models/Shipment.js";
import User from "../models/User.js";
import { check, id } from "../middleware/validation.js";
import { transaction } from "../services/inventory.js";
import { approvedSuppliers } from "./productController.js";
import SellerProfile from "../models/SellerProfile.js";
import TransporterProfile from "../models/TransporterProfile.js";

const applications = { seller: SellerProfile, transporter: TransporterProfile };
const decisions = {
  pending: ["approved", "rejected"], approved: ["suspended"],
  rejected: ["approved"], suspended: ["approved"]
};

export async function reviewApplication(req, res) {
  const { type } = req.params;
  const applicationId = id.parse(req.params.id);
  const { status, expectedStatus = status === "suspended" ? "approved" : "pending" } = req.body;
  check(Object.hasOwn(applications, type), "Invalid application type.", 400);
  const Model = applications[type];

  await transaction(async session => {
    const profile = await Model.findById(applicationId).session(session);
    check(profile, "Application not found.", 404);
    check(!profile.userId.equals(req.user._id), "Another administrator must review your application.", 403);
    check(profile.status === expectedStatus && decisions[expectedStatus].includes(status),
      "This decision is no longer available. Refresh the application.");
    profile.status = status;
    profile.reviewedBy = req.user._id;
    profile.reviewedAt = new Date();
    await profile.save({ session });
    await notify(session, [profile.userId], type + " application " + status);
  });
  res.json({ success: true, status });
}

export async function overview(req, res) {
  const review = "userId status createdAt reviewedAt";
  const [users, sellers, transporters, listings, orders, shipments, activity] = await Promise.all([
    User.find().select("name email isActive createdAt +isAdmin").sort("-createdAt").lean(),
    SellerProfile.find().select(review + " businessName mandiLocation businessAddress verification").sort("-updatedAt").lean(),
    TransporterProfile.find().select(review + " vehicleNumber vehicleType capacityKg serviceArea chargePerKm").sort("-updatedAt").lean(),
    Product.countDocuments({ active: true, archived: false }),
    Order.aggregate([{ $group: { _id: "$status", count: { $sum: 1 }, total: { $sum: "$total" } } }]),
    Shipment.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Order.find().select("commodity status kg total updatedAt").sort("-updatedAt").limit(15).lean()
  ]);
  const active = new Set(users.filter(u => u.isActive).map(u => String(u._id)));
  const approved = sellers.filter(s => s.status === "approved" && active.has(String(s.userId)));
  const visibleListings = await Product.countDocuments({ active: true, archived: false,
    sellerId: { $in: approved.map(s => s.userId) }, $expr: { $gte: ["$availableKg", "$minKg"] } });
  res.json({ success: true, users, sellers, transporters, listings, visibleListings, orders, shipments, activity });
}

const pageSize = 24;
const pageNumber = z.string().regex(/^[1-9]\d{0,5}$/).default("1");

function directory(Model, key, fields) {
  return async (req, res) => {
    const page = Number(pageNumber.parse(req.query.page));
    const [rows, total] = await Promise.all([
      Model.find().select(fields).sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      Model.countDocuments()
    ]);
    if (Model === Product) {
      const approved = new Set((await approvedSuppliers()).map(String));
      for (const p of rows) {
        p.visibility = p.archived ? "Archived" : !p.active ? "Hidden" :
          !approved.has(String(p.sellerId)) ? "Seller unavailable" :
          p.availableKg < p.minKg ? "Below minimum" : "Visible";
      }
    }
    res.json({ success: true, [key]: rows, page, pages: Math.ceil(total / pageSize), total });
  };
}

export const products = directory(Product, "products",
  "commodity variety grade businessName sellerId mandi price unit availableKg minKg active archived updatedAt");
export const orders = directory(Order, "orders",
  "commodity kg status businessName mandi destination goods freight total shipmentId updatedAt");
export const shipments = directory(Shipment, "shipments",
  "orderId commodity kg mandi destination status driverId vehicleNumber price updatedAt");

export async function changeAccess(req, res) {
  const user = await User.findOneAndUpdate(
    { _id: id.parse(req.params.id), isAdmin: { $ne: true }, isActive: !req.body.isActive },
    { $set: { isActive: req.body.isActive }, $inc: { sessionVersion: 1 } }
  );
  check(user, "This account cannot be changed.");
  res.json({ success: true });
}
