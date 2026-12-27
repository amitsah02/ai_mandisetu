import { z } from "zod";
import { Product, Movement } from "../models/Product.js";
import { move, transaction } from "../services/inventory.js";
import { check, text, quantity, money } from "../middleware/validation.js";
import Seller from "../models/SellerProfile.js";
import User from "../models/User.js";

export const listing = {
  commodity: text, grade: text, variety: text, price: money,
  unit: z.enum(["kg", "quintal", "tonne"]), minKg: quantity,
  destination: text, deliveryDays: quantity.max(365), freight: money.or(z.literal(0)),
  image: z.url({ protocol: /^https$/ }).max(1200).optional(), active: z.boolean().optional()
};

export async function approvedSuppliers(session) {
  const approved = await Seller.distinct("userId", { status: "approved" }).session(session || null);
  return User.distinct("_id", { _id: { $in: approved }, isActive: true }).session(session || null);
}

export async function catalog(req, res) {
  const sellers = await approvedSuppliers();
  const query = { active: true, archived: false, sellerId: { $in: sellers },
    $expr: { $gte: ["$availableKg", "$minKg"] } };
  const escape = value => new RegExp(text.parse(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  if (req.query.commodity) query.commodity = escape(req.query.commodity);
  if (req.query.mandi) query.mandi = escape(req.query.mandi);
  const products = await Product.find(query).select("-incomingKg -reservedKg -soldKg").sort("-updatedAt").limit(200).lean();
  res.json({ success: true, products });
}

export async function inventory(req, res) {
  const products = await Product.find({ sellerId: req.user._id, archived: false }).sort("-createdAt");
  const movements = await Movement.find({ productId: { $in: products.map(p => p._id) } }).sort("-createdAt").limit(100);
  res.json({ success: true, products, movements });
}

export async function createListing(req, res) {
  const { businessName, mandiLocation } = req.sellerProfile;
  const { openingKg, ...details } = req.body;
  const product = await transaction(async session => {
    const [item] = await Product.create([{ ...details, sellerId: req.user._id, businessName, mandi: mandiLocation }], { session });
    return openingKg ? move(session, item, "add", openingKg) : item;
  });
  res.status(201).json({ success: true, product });
}

const owned = req => ({ _id: req.params.id, sellerId: req.user._id, archived: false });

export async function editListing(req, res) {
  const filter = owned(req);
  const archive = req.method === "DELETE";
  if (["commodity", "grade", "variety", "unit"].some(field => field in (req.body || {}))) {
    filter.reservedKg = 0;
  }
  if (archive) Object.assign(filter, { reservedKg: 0, incomingKg: 0, availableKg: 0 });
  const product = await Product.findOneAndUpdate(filter, {
    $set: archive ? { active: false, archived: true } : req.body
  }, { returnDocument: "after", runValidators: true });
  check(product, "Check ownership and reservations. Only empty listings can be archived.", 404);
  res.json({ success: true, product });
}

export async function adjust(req, res) {
  const product = await transaction(async session => {
    const item = await Product.findOne(owned(req)).session(session);
    check(item, "Listing not found.", 404);
    return move(session, item, req.body.kind, req.body.kg);
  });
  res.json({ success: true, product });
}
