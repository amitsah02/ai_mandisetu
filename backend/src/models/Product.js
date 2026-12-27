import mongoose from "mongoose";

const { Schema } = mongoose;
const count = { type: Number, min: 0, default: 0 };
const product = new Schema({
  sellerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  commodity: { type: String, required: true, trim: true, lowercase: true },
  variety: String, grade: String, mandi: String, businessName: String, image: String,
  price: { type: Number, required: true, min: 0.01 },
  unit: { type: String, enum: ["kg", "quintal", "tonne"], required: true },
  minKg: { type: Number, min: 1, required: true },
  availableKg: count, reservedKg: count, incomingKg: count, soldKg: count,
  freight: Number, deliveryDays: Number, destination: String,
  active: { type: Boolean, default: true }, archived: { type: Boolean, default: false }
}, { timestamps: true });
product.index({ active: 1, commodity: 1, mandi: 1 });
product.index({ active: 1, archived: 1, updatedAt: -1 });

const movement = new Schema({
  productId: { type: Schema.Types.ObjectId, ref: "Product", required: true, index: true },
  orderId: Schema.Types.ObjectId, kind: String, kg: Number, availableKg: Number,
  reservedKg: Number, incomingKg: Number, soldKg: Number
}, { timestamps: true });

export const Product = mongoose.model("Product", product);
export const Movement = mongoose.model("InventoryMovement", movement);
