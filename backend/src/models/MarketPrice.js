import mongoose from "mongoose";

// A series identifies one mandi, commodity, variety and grade across report dates.
const price = new mongoose.Schema({
  series: String, state: String, district: String, market: String,
  commodity: String, variety: String, grade: String,
  min: Number, max: Number, modal: Number, currency: String, unit: String, unitBasis: String,
  date: String, source: String, fetchedAt: Date
}, { versionKey: false });
price.index({ series: 1, date: -1 }, { unique: true });
price.index({ date: -1, market: 1, commodity: 1 });

export const MarketPrice = mongoose.model("MarketPrice", price);
export const PriceSync = mongoose.model("PriceSync", new mongoose.Schema({
  _id: String, attemptedAt: Date, fetchedAt: Date, runningUntil: Date,
  source: String, limited: Boolean, error: String
}));
