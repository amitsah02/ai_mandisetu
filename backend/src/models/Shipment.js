import mongoose from "mongoose";
const { Schema } = mongoose;
const id = Schema.Types.ObjectId;

const shipment = new Schema({
  orderId: { type: id, required: true, index: true }, buyerId: id, sellerId: id,
  commodity: String, kg: Number, mandi: String, destination: String,
  quotes: [{ driverId: id, amount: Number, hours: Number, vehicleType: String }],
  driverId: id, vehicleNumber: String, contactPhone: String, price: Number,
  busy: { type: Boolean, default: false },
  status: { type: String, enum: ["requested", "assigned", "picked_up", "in_transit", "delivered", "cancelled"],
    default: "requested" },
  history: [{ status: String, at: Date }]
}, { timestamps: true });
shipment.index({ driverId: 1 }, { unique: true, partialFilterExpression: { busy: true } });
shipment.index({ buyerId: 1, sellerId: 1 });
shipment.index({ sellerId: 1, updatedAt: -1 });
shipment.index({ driverId: 1, updatedAt: -1 });
shipment.index({ status: 1 });
export default mongoose.model("Shipment", shipment);
