import Bid from "../models/Bid.js";
import { Requirement } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { notify } from "../models/Notification.js";
import { transaction } from "../services/inventory.js";
import { reserve, saveContact, same } from "../services/orders.js";
import { check } from "../middleware/validation.js";

const onTime = (days, deliverBy) => Date.now() + days * 86400000 <= deliverBy.getTime();

export async function opportunities(req, res) {
  const sellerId = req.user._id;
  const [requests, bids, products] = await Promise.all([
    Requirement.find({ buyerId: { $ne: sellerId }, status: "open", deadline: { $gt: new Date() } })
      .select("-buyerId -budget").sort("deadline"),
    Bid.find({ sellerId }).sort("-createdAt"),
    Product.find({ sellerId, active: true, archived: false })
  ]);
  res.json({ success: true, requests, products, bids });
}

export async function submitBid(req, res) {
  const sellerId = req.user._id;
  const { productId, kg, price, freight, deliveryDays } = req.body;
  const bid = await transaction(async session => {
    const demand = await Requirement.findOneAndUpdate({
      _id: req.params.id, buyerId: { $ne: sellerId }, status: "open", deadline: { $gt: new Date() }
    }, { $inc: { revision: 1 } }, { session });
    check(demand && onTime(deliveryDays, demand.deliverBy), "Check the bid deadline and delivery time.");
    const item = await Product.findOne({ _id: productId, sellerId, active: true, archived: false }).session(session);
    check(item && item.commodity === demand.commodity && same(item.grade, demand.grade) &&
      item.availableKg >= kg && kg >= item.minKg && kg <= demand.kg, "Check the lot, grade and offered quantity.");
    const [offer] = await Bid.create([{
      requirementId: demand._id, sellerId, productId, kg, price, freight, deliveryDays,
      destination: demand.destination, commodity: item.commodity, grade: item.grade, variety: item.variety,
      businessName: item.businessName, minKg: item.minKg, unit: item.unit
    }], { session });
    await notify(session, [demand.buyerId], "New quote for " + demand.commodity);
    return offer;
  });
  res.status(201).json({ success: true, bid });
}

export async function accept(req, res) {
  const buyerId = req.user._id;
  const { offers, ...contact } = req.body;
  check(new Set(offers.map(o => o.bidId.toLowerCase())).size === offers.length, "Choose each bid only once.");
  const orders = await transaction(async session => {
    const demand = await Requirement.findOneAndUpdate(
      { _id: req.params.id, buyerId, status: "open" }, { $set: { status: "accepted" } }, { session }
    );
    check(demand && same(contact.destination, demand.destination), "Check the request and delivery city.");
    check(offers.reduce((n, o) => n + o.kg, 0) === demand.kg, "Allocate exactly the requested quantity.");
    const created = [];
    for (const { bidId, kg } of offers) {
      const bid = await Bid.findOne({ _id: bidId, requirementId: demand._id, status: "offered" }).session(session);
      check(bid && kg >= bid.minKg && kg <= bid.kg && onTime(bid.deliveryDays, demand.deliverBy),
        "An offer is outside its quantity or delivery limits.");
      const current = await Product.exists({ _id: bid.productId, sellerId: bid.sellerId, commodity: bid.commodity,
        grade: bid.grade, variety: bid.variety, unit: bid.unit }).session(session);
      check(current, "A quoted listing changed. Review the offers.");
      created.push(await reserve(session, buyerId, { productId: bid.productId, kg }, contact, bid));
      bid.status = "accepted";
      bid.acceptedKg = kg;
      bid.decidedAt = new Date();
      await bid.save({ session });
      await notify(session, [bid.sellerId], "Quote accepted for " + kg + " kg of " + bid.commodity);
    }
    const cost = created.reduce((sum, order) => sum + Math.round(order.total * 100), 0);
    check(!demand.budget || cost <= Math.round(demand.budget * 100), "Selected offers exceed your budget.");
    await Bid.updateMany({ requirementId: demand._id, status: "offered" },
      { $set: { status: "declined", decidedAt: new Date() } }, { session });
    await saveContact(session, buyerId, contact);
    return created;
  });
  res.status(201).json({ success: true, orders });
}
