const ref = value => value ? `#${String(value).slice(-6)}` : "—";

export default function DeliveryDetails({ load, compact = false }) {
  return <div className="delivery-details">
    <strong>{load.mandi || "Pickup not provided"} → {load.destination || "Destination not provided"}</strong>
    <small>{load.commodity} · {Number(load.kg).toLocaleString("en-IN")} kg · Shipment {ref(load._id)}</small>
    {!compact && <small>Order {load.orderId ? ref(load.orderId) : "shown after assignment"}</small>}
  </div>;
}
