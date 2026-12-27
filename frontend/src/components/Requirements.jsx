import { Compare } from "./Offers";
import { Form, Resource } from "./MarketUI";

export default function Requirements({ initial }) {
  return <Resource path="orders/requirements">{({ requirements, bids, delivery }, mutate) => <>
    <h2>Purchase requirements</h2>
    <details open={!!initial}><summary>Request supplier quotations</summary>
      <Form initial={initial} fields={{ commodity: "Commodity", grade: "Grade", amount: ["Quantity", "number"],
        unit: ["Unit", ["quintal", "kg", "tonne"]], destination: "Delivery city or district",
        budget: ["Maximum landed cost (₹, optional)", "number", true],
        deadline: ["Bid closing time", "datetime-local"], deliverBy: ["Deliver by", "datetime-local"] }}
        label="Publish request" submit={body => mutate("orders/requirements", body)} />
    </details>
    <div className="grid">{requirements.map(r => <article key={r._id}>
      <strong>{r.commodity} · {r.kg} kg · {r.grade}</strong>
      <p>{r.destination} · {r.status} · bids close {new Date(r.deadline).toLocaleString()}</p>
      <Compare demand={r} bids={bids.filter(b => b.requirementId === r._id)} delivery={delivery} mutate={mutate} />
      {r.status === "open" && <Form label="Close request" submit={() => mutate("orders/requirements/" + r._id, {}, "DELETE")} />}
    </article>)}</div>
  </>}</Resource>;
}
