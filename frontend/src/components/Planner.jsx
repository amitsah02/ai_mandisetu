import { useState } from "react";
import { Form, Resource } from "./MarketUI";
import Checkout from "./Checkout";
import { api } from "../services/api";
import { kg, rupees } from "../services/units";
import { useMarketDay } from "../services/useMarketDay";

const quintalPrice = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 3 });

function SupplierPrices({ line, report, today }) {
  const current = report?.date === today && !report?.stale;
  return <section>
    <strong>{line.supplier} · {line.mandi}</strong>
    <p>{line.variety} · {line.grade} · {line.kg} kg · {line.deliveryDays} days</p>
    <dl className="listing-facts">
      <div><dt>Seller asking price</dt>
        <dd>{rupees(line.price)}/{line.unit}</dd>
        {report && line.unit !== "quintal" &&
          <dd>{quintalPrice.format(line.price * kg.quintal / kg[line.unit])}/quintal</dd>}
      </div>
      <div><dt>Mandi modal price</dt>
        <dd>{report ? rupees(report.modal) + "/quintal" : "No matching report"}</dd>
      </div>
      <div><dt>Seller goods total</dt><dd>{rupees(line.goods)}</dd></div>
      <div><dt>Freight</dt><dd>{rupees(line.freight)}</dd></div>
    </dl>
    {report && <p className="listing-updated">
      {report.market}, {report.district}, {report.state} · {report.source}<br />
      <time dateTime={report.date}>{report.date}</time> · {current ? "Reported today" : "Earlier report"}
      {report.cached && " · Cached"}
    </p>}
  </section>;
}

function Review({ plan, destination, onPlaced }) {
  const [open, setOpen] = useState(false);
  async function order(contact) {
    const lines = plan.lines.map(({ productId, kg, price, unit, freight, version }) =>
      ({ productId, kg, price, unit, freight, version }));
    await api("orders", { ...contact, lines });
    onPlaced();
  }
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Review checkout</summary>
    {open && <Resource path="orders">{({ delivery }) =>
      <Checkout delivery={delivery} total={plan.total} destination={destination} submit={order} />
    }</Resource>}
  </details>;
}

export default function Planner({ initial, initialResult }) {
  const [result, setResult] = useState(initialResult || null);
  async function calculate(data) {
    setResult(null);
    setResult(await api("planner", data));
  }
  return <>
    <h2>Smart procurement planner</h2>
    <p>Landed cost uses seller prices and estimated freight. Mandi prices are for comparison only.</p>
    <div className="feature-content" onChange={() => setResult(null)}>
      <Form initial={initial} fields={{ commodity: "Commodity", amount: ["Quantity", "number"],
        unit: ["Unit", ["quintal", "tonne", "kg"]], destination: "Delivery city or district",
        grade: ["Grade (optional)", "text", true], days: ["Maximum delivery days", "number"],
        budget: ["Budget (₹, optional)", "number", true] }} label="Compare suppliers" submit={calculate} />
    </div>
    {result && <PlanResults result={result} />}
  </>;
}

export function PlanResults({ result, explanation }) {
  const today = useMarketDay(result.today);
  const [placed, setPlaced] = useState(false);
  if (placed) return <p className="notice">Order placed. View My Orders for updates.</p>;
  return <>
    <p className="notice">{result.kg} kg to {result.destination} · {explanation || result.reason}</p>
    {result.limited && !explanation && <p>Comparison limited to 16 lots selected by estimated cost and availability.</p>}
    <div className="grid">
      {result.plans.map((plan, i) => <article key={i} className="listing-card">
        <small>{i ? "Alternative " + i : "Lowest estimated cost"}</small>
        {plan.lines.map(line => <SupplierPrices key={line.productId} line={line} today={today}
          report={result.references?.[line.productId]} />)}
        <h2>Estimated landed cost · {rupees(plan.total)}</h2>
        <Review plan={plan} destination={result.destination} onPlaced={() => setPlaced(true)} />
      </article>)}
    </div>
  </>;
}
