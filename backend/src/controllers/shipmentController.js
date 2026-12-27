import Shipment from "../models/Shipment.js";
import Transporter from "../models/TransporterProfile.js";
import User from "../models/User.js";
import { Order } from "../models/Order.js";
import { notify } from "../models/Notification.js";
import { check, money } from "../middleware/validation.js";
import { transaction } from "../services/inventory.js";
import { same, totalCost, transition } from "../services/orders.js";

const eligible = (vehicle, shipment) => vehicle && vehicle.capacityKg >= shipment.kg &&
  vehicle.serviceArea.split(",").some(city => same(city, shipment.destination));

export const quoteAmount = money.min(0.01).refine(amount => amount === Math.round(amount * 100) / 100);

function shipmentOrder(load, session) {
  const dispatched = ["picked_up", "in_transit"].includes(load.status);
  return Order.findOne({ _id: load.orderId, shipmentId: load._id, buyerId: load.buyerId,
    sellerId: load.sellerId, status: dispatched ? "dispatched" : "confirmed" }).session(session);
}

export async function requestShipment(req, res) {
  const buyerId = req.user._id;
  const shipmentId = await transaction(async session => {
    const order = await Order.findOne({ _id: req.body.orderId, buyerId, status: "confirmed", shipmentId: null }).session(session);
    check(order, "Choose a confirmed order without a shipment.");
    check(!order.bidId || order.freight > 0, "This supplier agreement has no allowance for a paid transporter.");
    const { sellerId, commodity, kg, mandi, destination } = order;
    const [entry] = await Shipment.create([{ orderId: order._id, buyerId, sellerId, commodity, kg, mandi,
      destination, history: [{ status: "requested", at: new Date() }] }], { session });
    order.shipmentId = entry._id;
    await order.save({ session });
    await notify(session, [sellerId], "Transport requested for " + commodity);
    return entry._id;
  });
  res.status(201).json({ success: true, shipmentId });
}

export async function listShipments(req, res) {
  const id = req.user._id;
  const shipments = await Shipment.find({ $or: [{ buyerId: id }, { sellerId: id }] }).sort("-updatedAt").lean();
  const orders = await Order.find({ buyerId: id, _id: { $in: shipments.map(s => s.orderId) } })
    .select("goods originalFreight total shipmentId").lean();
  const purchases = new Map(orders.map(o => [String(o._id), o]));
  for (const load of shipments) {
    const order = purchases.get(String(load.orderId));
    if (!order || !same(load.buyerId, id)) {
      load.quotes = [];
      continue;
    }
    load.originalFreight = order.originalFreight;
    load.goods = order.goods;
    if (same(order.shipmentId, load._id)) load.total = order.total;
    load.quotes = load.quotes.map(({ _id, amount, hours, vehicleType }) =>
      ({ _id, amount, hours, vehicleType, total: totalCost(order.goods, amount) }));
  }
  res.json({ success: true, shipments });
}

export async function deliveries(req, res) {
  const driverId = req.user._id;
  const open = await Shipment.find({ status: "requested", sellerId: { $ne: driverId }, buyerId: { $ne: driverId } });
  const available = open.filter(s => eligible(req.transporterProfile, s)).map(s => {
    const mine = s.quotes.find(q => same(q.driverId, driverId));
    return { _id: s._id, mandi: s.mandi, destination: s.destination, kg: s.kg, commodity: s.commodity,
      mine: mine?.amount, mineHours: mine?.hours };
  });
  const assigned = await Shipment.find({ driverId }).select("-quotes").sort("-updatedAt").lean();
  const contacts = await Order.find({ _id: { $in: assigned.filter(s => s.busy).map(s => s.orderId) } })
    .select("shipmentId address phone").lean();
  // A cancelled shipment and its replacement can share the same order and driver.
  const delivery = new Map(contacts.map(o => [String(o.shipmentId), { address: o.address, phone: o.phone }]));
  for (const load of assigned) {
    if (load.busy) load.delivery = delivery.get(String(load._id));
  }
  res.json({ success: true, available, assigned });
}

export async function quote(req, res) {
  const driverId = req.user._id;
  const vehicle = req.transporterProfile;
  await transaction(async session => {
    const load = await Shipment.findOne({ _id: req.params.id, status: "requested", buyerId: { $ne: driverId },
      sellerId: { $ne: driverId }, "quotes.driverId": { $ne: driverId } }).session(session);
    check(load && eligible(vehicle, load), "Unavailable load or duplicate quote.");
    const order = await shipmentOrder(load, session);
    check(order, "Shipment closed.");
    check(!order.bidId || req.body.amount <= order.freight, "Quote exceeds the agreed freight allowance.");
    load.quotes.push({ ...req.body, driverId, vehicleType: vehicle.vehicleType });
    await load.save({ session });
    await notify(session, [load.buyerId, load.sellerId], "Transport quote for " + load.commodity);
  });
  res.status(201).json({ success: true });
}

export async function updateShipment(req, res) {
  const { status, quoteId } = req.body;
  const actor = req.user._id;
  await transaction(async session => {
    const load = await Shipment.findById(req.params.id).session(session);
    check(load, "Shipment not found.", 404);
    check(!["delivered", "cancelled"].includes(load.status), "Shipment closed.", 403);
    const order = await shipmentOrder(load, session);
    check(order, "Shipment closed.");
    if (status === "assigned") {
      check(same(load.buyerId, actor) && load.status === "requested" && quoteId, "Select an open quote.", 403);
      const offer = load.quotes.id(quoteId);
      check(offer && quoteAmount.safeParse(offer.amount).success &&
        (!order.bidId || offer.amount <= order.freight), "Quote unavailable.");
      const vehicle = await Transporter.findOne({ userId: offer.driverId, status: "approved" }).session(session);
      check(eligible(vehicle, load) && same(vehicle.vehicleType, offer.vehicleType) &&
        await User.exists({ _id: offer.driverId, isActive: true }).session(session),
        "Vehicle no longer available.");
      load.driverId = offer.driverId;
      load.vehicleNumber = vehicle.vehicleNumber;
      load.contactPhone = vehicle.contactPhone;
      load.price = offer.amount;
      load.busy = true;
      order.originalFreight ??= order.freight;
      order.freight = offer.amount;
      order.total = totalCost(order.goods, order.freight);
      await order.save({ session });
    } else if (status === "cancelled") {
      check(same(load.buyerId, actor) && ["assigned", "requested"].includes(load.status), "Cannot cancel now.", 403);
      order.shipmentId = undefined;
      order.freight = order.originalFreight ?? order.freight;
      order.total = totalCost(order.goods, order.freight);
      load.busy = false;
      await order.save({ session });
    } else {
      const next = { assigned: "picked_up", picked_up: "in_transit", in_transit: "delivered" };
      check(same(load.driverId, actor) && req.transporterProfile && next[load.status] === status,
        "Invalid shipment update.", 403);
      if (status === "picked_up") await transition(session, order, "dispatched", actor);
      if (status === "delivered") {
        load.busy = false;
        await transition(session, order, "delivered", actor);
      }
    }
    load.status = status;
    load.history.push({ status, at: new Date() });
    // The unique busy-driver index also covers simultaneous selections on different loads.
    try {
      await load.save({ session });
    } catch (error) {
      check(error.code !== 11000, "This transporter already has an active shipment. Choose another quote.");
      throw error;
    }
    await notify(session, [load.sellerId, load.buyerId, load.driverId].filter(Boolean), load.commodity + " shipment " + status);
  });
  res.json({ success: true });
}
