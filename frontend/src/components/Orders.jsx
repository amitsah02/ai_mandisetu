import { lazy } from "react";
import { Form, Resource } from "./MarketUI";
import { rupees } from "../services/units";

const OrderChart = lazy(() => import("./Reports").then(module => ({ default: module.OrderChart })));

export default function Orders({ sales = false, updates, go }) {
  return <Resource path={sales ? "orders/sales" : "orders"} updates={updates}>{({ orders }, mutate) => <>
    <h2>{sales ? "Customer orders" : "Purchase history"}</h2>
    <p>{orders.filter(o => o.status === "reserved").length} awaiting confirmation ·
      {sales ? " Revenue " : " Delivered purchases "}
      {rupees(orders.filter(o => o.status === "delivered").reduce((sum, o) => sum + (sales ? o.goods : o.total), 0))}</p>
    {sales && <OrderChart orders={orders} />}
    <div className="grid">{orders.map(order => {
      const status = order.status;
      const action = sales ? { reserved: "confirmed", confirmed: "dispatched" }[status]
        : status === "dispatched" ? "delivered" : null;
      const update = next => mutate("orders/" + order._id, { status: next }, "PATCH");
      return <article key={order._id}>
        <small>#{order._id.slice(-8)} · {status}</small>
        <h2>{order.commodity} · {order.kg} kg</h2>
        <p>{order.businessName} · {order.mandi} → {order.destination}</p>
        {order.shipmentId && order.originalFreight != null && <p>Original freight estimate {rupees(order.originalFreight)}</p>}
        <p>Goods {rupees(order.goods)} + freight {rupees(order.freight)} = {rupees(order.total)}</p>
        {!sales && order.shipmentId && <button type="button" className="link-button" onClick={() => go("Logistics")}>
          View shipment #{order.shipmentId.slice(-6)}
        </button>}
        <p>{order.address} · {order.phone}</p>
        <details><summary>Order history</summary>
          {order.history.map(h => <p key={h._id}>{h.status} · {new Date(h.at).toLocaleString()}</p>)}
        </details>
        {!order.shipmentId && <>
          {!sales && status === "confirmed" && (order.bidId && order.freight === 0
            ? <p>This supplier agreement has no paid freight allowance. The seller can dispatch directly.</p>
            : <Form label="Request transport quotes" submit={async () => {
              await mutate("shipments", { orderId: order._id });
              go("Logistics");
            }} />)}
          {action && <Form label={action === "confirmed" ? "Confirm stock" : action === "dispatched" ? "Mark dispatched" : "Confirm receipt"}
            submit={() => update(action)} />}
          {["reserved", "confirmed"].includes(status) && <Form label="Cancel order" submit={() => update("cancelled")} />}
        </>}
      </article>;
    })}</div>
  </>}</Resource>;
}
