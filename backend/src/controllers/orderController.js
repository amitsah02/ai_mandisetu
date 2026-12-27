import Bid from "../models/Bid.js";
import { Order, Requirement } from "../models/Order.js";
import { transaction, toKg } from "../services/inventory.js";
import { reserve, saveContact, transition, same } from "../services/orders.js";
import { check } from "../middleware/validation.js";
import Seller from "../models/SellerProfile.js";

export async function checkout(req, res) {
  const { lines, ...contact } = req.body;
  check(new Set(lines.map(line => line.productId)).size === lines.length, "Combine identical lots.");
  const orders = await transaction(async session => {
    const created = [];
    for (const line of lines) created.push(await reserve(session, req.user._id, line, contact));
    await saveContact(session, req.user._id, contact);
    return created;
  });
  res.status(201).json({ success: true, orders });
}

export async function changeOrder(req, res) {
  const { status } = req.body;
  const userId = req.user._id;
  await transaction(async session => {
    const order = await Order.findById(req.params.id).session(session);
    check(order && !order.shipmentId, "Order unavailable or managed by a transporter.");
    const seller = same(order.sellerId, userId) &&
      await Seller.exists({ userId, status: "approved" }).session(session);
    const buyer = same(order.buyerId, userId);
    const valid = {
      cancelled: (buyer || seller) && ["reserved", "confirmed"].includes(order.status),
      confirmed: seller && order.status === "reserved" && order.expiresAt > new Date(),
      dispatched: seller && order.status === "confirmed",
      delivered: buyer && order.status === "dispatched"
    };
    check(valid[status], "This change is not allowed.", 403);
    await transition(session, order, status, userId);
  });
  res.json({ success: true });
}

export async function createRequirement(req, res) {
  const { amount, unit, deadline, deliverBy, ...details } = req.body;
  check(deadline > new Date() && deliverBy > deadline, "Set a future closing time before delivery.", 400);
  const requirement = await Requirement.create({ ...details, buyerId: req.user._id,
    commodity: details.commodity.toLowerCase(), kg: toKg(amount, unit), deadline, deliverBy });
  res.status(201).json({ success: true, requirement });
}

export async function cancelRequirement(req, res) {
  await transaction(async session => {
    const result = await Requirement.findOneAndUpdate({ _id: req.params.id, buyerId: req.user._id, status: "open" },
      { $set: { status: "cancelled" } }, { session });
    check(result, "This request is no longer open.");
    await Bid.updateMany({ requirementId: result._id }, { $set: { status: "declined", decidedAt: new Date() } }, { session });
  });
  res.json({ success: true });
}
