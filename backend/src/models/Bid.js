import mongoose from "mongoose";
const { Schema } = mongoose;
const id = Schema.Types.ObjectId;
const bid = new Schema({
  requirementId: { type: id, required: true }, productId: id, sellerId: { type: id, index: true },
  businessName: String, commodity: String, grade: String, destination: String, variety: String,
  price: Number, unit: String, kg: Number, minKg: Number, freight: Number, deliveryDays: Number,
  status: { type: String, enum: ["offered", "accepted", "declined"], default: "offered" },
  acceptedKg: Number, decidedAt: Date
}, { timestamps: true });
bid.index({ requirementId: 1, sellerId: 1 }, { unique: true });
export default mongoose.model("Bid", bid);
