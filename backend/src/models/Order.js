import mongoose from "mongoose";

const { Schema } = mongoose;
const id = Schema.Types.ObjectId;
const order = new Schema({
  buyerId: { type: id, index: true, required: true },
  sellerId: { type: id, index: true, required: true },
  productId: { type: id, required: true },
  requirementId: id, bidId: id,
  commodity: String, variety: String, grade: String, mandi: String, businessName: String,
  kg: Number, unit: String, price: Number, goods: Number, originalFreight: Number, freight: Number, total: Number,
  phone: String, address: String, destination: String, deliveryDays: Number,
  status: { type: String, enum: ["reserved", "confirmed", "dispatched", "delivered", "cancelled", "expired"], default: "reserved" },
  expiresAt: Date, shipmentId: id,
  history: [{ status: String, at: Date, actor: id }]
}, { timestamps: true });
order.index({ status: 1, expiresAt: 1 });
export const Order = mongoose.model("Order", order);

const requirement = new Schema({
  buyerId: { type: id, index: true }, commodity: String, grade: String, kg: Number, destination: String,
  budget: Number, deadline: Date, deliverBy: Date,
  status: { type: String, enum: ["open", "accepted", "cancelled"], default: "open" },
  revision: { type: Number, default: 0 }
}, { timestamps: true });
requirement.index({ status: 1, deadline: 1 });
export const Requirement = mongoose.model("PurchaseRequirement", requirement);
