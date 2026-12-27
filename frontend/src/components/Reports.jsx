import { BarChart, Bar, CartesianGrid, Tooltip, XAxis, YAxis, ResponsiveContainer } from "recharts";
import { Resource } from "./MarketUI";
import { rupees } from "../services/units";

export function OrderChart({ orders }) {
  const counts = {};
  for (const order of orders) counts[order.status] = (counts[order.status] || 0) + 1;
  if (!orders.length) return <p>No orders yet.</p>;
  const data = Object.entries(counts).map(([status, orders]) => ({ status, orders }));
  return <div className="chart">
    <ResponsiveContainer width="100%" height={210}>
      <BarChart data={data} layout="vertical">
        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
        <XAxis type="number" allowDecimals={false} />
        <YAxis type="category" dataKey="status" width={94} fontSize={13} />
        <Tooltip /><Bar dataKey="orders" fill="#116548" radius={5} />
      </BarChart>
    </ResponsiveContainer>
  </div>;
}

export default function Reports() {
  return <Resource path="insights/summary">{({ orders, requests }) => <>
    <h2>Purchasing summary</h2>
    <div className="grid">
      <article><small>OPEN REQUESTS</small><h2>{requests}</h2></article>
      <article><small>DELIVERED SPEND</small><h2>{rupees(orders.filter(o => o.status === "delivered")
        .reduce((n, order) => n + order.total, 0))}</h2></article>
    </div>
    <OrderChart orders={orders} />
    {orders.slice(0, 5).map(o => <p key={o._id}>{new Date(o.createdAt).toLocaleDateString()} · {o.commodity} · {o.kg} kg · {o.status}</p>)}
  </>}</Resource>;
}
