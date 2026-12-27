import { Product } from "../models/Product.js";
import { Order } from "../models/Order.js";
import { notify } from "../models/Notification.js";
import Seller from "../models/SellerProfile.js";
import User from "../models/User.js";
import { check } from "../middleware/validation.js";
import { move, transaction, units } from "./inventory.js";

export const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
export function goodsCost(price, unit, kg) {
  const paise = Math.round(price * 100) * kg;
  check(Number.isSafeInteger(paise), "Order value too large.", 400);
  return Math.round(paise / units[unit]) / 100;
}
export const totalCost = (goods, freight) => Math.round((goods + freight) * 100) / 100;

export async function reserve(session, buyerId, line, contact, bid) {
  const item = await Product.findOne({ _id: line.productId, active: true, archived: false }).session(session);
  check(item && !same(item.sellerId, buyerId), "Choose another supplier.");
  check(await Seller.exists({ userId: item.sellerId, status: "approved" }).session(session)
    && await User.exists({ _id: item.sellerId, isActive: true }).session(session), "Supplier unavailable.");
  const { commodity, grade, variety, mandi, businessName, sellerId } = item;
  const { price, unit, freight, destination, deliveryDays } = bid || item;
  check(same(destination, contact.destination), "The destination doesn’t match the freight estimate.");
  if (!bid) check(line.price === price && line.unit === unit && line.freight === freight &&
    line.version === item.updatedAt.toISOString(), "The listing changed. Review the latest price and stock.");
  const goods = goodsCost(price, unit, line.kg);
  check(goods > 0, "Choose a larger quantity.");
  const [order] = await Order.create([{
    buyerId, sellerId, commodity, grade, variety, mandi, businessName, productId: item._id,
    bidId: bid?._id, requirementId: bid?.requirementId, kg: line.kg, price, unit, goods, freight,
    originalFreight: freight, total: totalCost(goods, freight), destination, deliveryDays,
    phone: contact.phone, address: contact.address, expiresAt: new Date(Date.now() + 86400000),
    history: [{ status: "reserved", actor: buyerId, at: new Date() }]
  }], { session });
  await move(session, item, "reserve", line.kg, order._id);
  await notify(session, [sellerId, buyerId], commodity + " · " + line.kg + " kg reserved");
  return order;
}

export async function saveContact(session, userId, contact) {
  if (contact.save) await User.updateOne({ _id: userId },
    { $set: { delivery: { phone: contact.phone, address: contact.address, destination: contact.destination } } }, { session });
}

export async function transition(session, order, status, actor) {
  if (["cancelled", "expired", "delivered"].includes(status)) {
    const item = await Product.findById(order.productId).session(session);
    await move(session, item, status === "delivered" ? "sell" : "release", order.kg, order._id);
  }
  order.status = status;
  order.history.push({ status, actor, at: new Date() });
  await order.save({ session });
  await notify(session, [order.sellerId, order.buyerId], order.commodity + " order " + status);
}

export async function releaseExpired() {
  const due = await Order.find({ status: "reserved", expiresAt: { $lte: new Date() } }).select("_id").limit(100);
  for (const item of due) {
    await transaction(async session => {
      const order = await Order.findOne({ _id: item._id, status: "reserved", expiresAt: { $lte: new Date() } }).session(session);
      if (order) await transition(session, order, "expired");
    });
  }
}
