import { useState } from "react";
import Checkout from "./Checkout";
import { Form, Resource } from "./MarketUI";
import { kg, rupees } from "../services/units";

export function Compare({ demand, bids, delivery, mutate }) {
  const [amounts, setAmounts] = useState({});
  const offers = bids.filter(b => amounts[b._id] > 0).map(b => ({ bidId: b._id, kg: amounts[b._id] }));
  const allocated = offers.reduce((n, b) => n + b.kg, 0);
  const total = bids.reduce((sum, b) => sum + (amounts[b._id] > 0 ?
    Math.round(amounts[b._id] * b.price * 100 / kg[b.unit]) / 100 + b.freight : 0), 0);
  return <>
    {bids.map(b => <div key={b._id}>
      <p>{b.businessName} · {b.variety} · {rupees(b.price)}/{b.unit} + {rupees(b.freight)} freight · {b.deliveryDays} days</p>
      {demand.status === "open" ? <label>Allocate {b.minKg}–{b.kg} kg or leave blank
        <input type="number" min="0" max={b.kg} onChange={e => setAmounts({ ...amounts, [b._id]: Number(e.target.value) })} />
      </label> : <small>{b.status} {b.acceptedKg}</small>}
    </div>)}
    {demand.status === "open" && <>
      <p>{allocated} / {demand.kg} kg · {rupees(total)} {demand.budget && "of " + rupees(demand.budget)}</p>
      {allocated === demand.kg && (!demand.budget || total <= demand.budget) &&
        <Checkout delivery={delivery} total={total} destination={demand.destination}
          submit={data => mutate("orders/requirements/" + demand._id + "/accept", { ...data, offers })} />}
    </>}
  </>;
}

export default function Offers() {
  return <Resource path="orders/opportunities">{({ requests, products, bids }, mutate) => <>
    <h2>Open requests</h2>
    {!requests.length && <p>No requests are accepting bids.</p>}
    <div className="grid">{requests.map(r => <article key={r._id}>
      <strong>{r.commodity} · {r.grade} · {r.kg} kg to {r.destination}</strong>
      <p>Bid by {new Date(r.deadline).toLocaleString()} · deliver by {new Date(r.deliverBy).toLocaleString()}</p>
      {!bids.some(b => b.requirementId === r._id) && products.filter(p =>
        p.commodity === r.commodity && p.grade.toLowerCase() === r.grade.toLowerCase()).map(p =>
        <details key={p._id}><summary>Quote {p.variety} · {p.availableKg} kg available</summary>
          <Form fields={{ kg: ["Offered kg", "number"], price: ["₹ per " + p.unit, "number"],
            freight: ["Freight (₹)", "number"], deliveryDays: ["Delivery days", "number"] }}
            label="Submit quote" submit={data => mutate("orders/requirements/" + r._id + "/bids", { ...data, productId: p._id })} />
        </details>)}
    </article>)}</div>
    <h2>My quotations</h2>
    {bids.map(b => <p key={b._id}>{b.commodity} · {b.acceptedKg || b.kg} kg at {rupees(b.price)}/{b.unit} · {b.status}</p>)}
  </>}</Resource>;
}
