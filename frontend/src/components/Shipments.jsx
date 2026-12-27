import { ArrowLeft, Package, Truck } from "lucide-react";
import { Form, Resource } from "./MarketUI";
import { EmptyState, PageHeader, StatusBadge } from "./AppLayout";
import { rupees } from "../services/units";
import DeliveryDetails from "./DeliveryDetails";
import { deliveryLabel } from "../services/deliveryStatus";

const next = { assigned: "picked_up", picked_up: "in_transit", in_transit: "delivered" };

function Route({ load }) {
  return <>
    <DeliveryDetails load={load} />
    <StatusBadge status={deliveryLabel(load.status)} />
    {load.originalFreight != null && <p>Original freight estimate · {rupees(load.originalFreight)}</p>}
    {load.price != null && <p>{load.status === "cancelled" ? "Previously accepted charge (shipment cancelled)" : "Confirmed shipping charge"}: {rupees(load.price)}</p>}
    {load.total != null && <p>Goods {rupees(load.goods)} · Order total <strong>{rupees(load.total)}</strong></p>}
    {load.vehicleNumber && load.status !== "cancelled" && <p>Assigned vehicle · {load.vehicleNumber}{load.contactPhone && ` · ${load.contactPhone}`}</p>}
    {load.history?.length > 0 && <details><summary>Progress history</summary>
      {load.history.map((h, index) => <p key={h._id || index}>{new Date(h.at).toLocaleString()} · {deliveryLabel(h.status)}</p>)}
    </details>}
  </>;
}

function DriverDeliveries({ vehicle, updates, go }) {
  return <>
    <PageHeader eyebrow="TRANSPORTER WORKSPACE" title="Delivery management"
      description="Quote on eligible requests and update shipments assigned to you. Buyers choose which quote to accept."
      action={<button className="btn btn-secondary" onClick={() => go("Transporter Dashboard")}><ArrowLeft size={16} /> Dashboard</button>} />
    <Resource path="shipments/deliveries" updates={updates}>{({ available, assigned }, mutate) => {
      const open = assigned.filter(s => next[s.status]);
      const history = assigned.filter(s => !next[s.status]);
      return <>
        <section className="delivery-section">
          <div className="delivery-section-head"><h2>Available delivery jobs <span>{available.length}</span></h2>
            <p>Matches {vehicle?.vehicleNumber || "your vehicle"} capacity and service areas. A quote is an offer, not an assignment.</p></div>
          {available.length ? <div className="delivery-grid">{available.map(s => <article className="delivery-card" key={s._id}>
            <Route load={s} />
            {s.mine != null ? <p className="delivery-note">Your quotation · <strong>{rupees(s.mine)}</strong>
              {s.mineHours != null && ` · ${s.mineHours} hours`} · awaiting buyer selection</p> :
              <Form label="Submit quotation" submit={data => mutate("shipments/" + s._id + "/quotes", data)}>
                <label>Transporter quotation (₹)<input name="amount" type="number" required min="0.01" max="1000000" step="0.01" /></label>
                <label>Estimated delivery hours<input name="hours" type="number" required min="1" max="10000000" step="1" /></label>
              </Form>}
          </article>)}</div> : <EmptyState icon={Package} title="No matching delivery jobs"
            description="New requests that fit your vehicle capacity and service area appear here." />}
        </section>
        <section className="delivery-section">
          <div className="delivery-section-head"><h2>Assigned shipments <span>{open.length}</span></h2>
            <p>Only shipments the buyer assigns to you can be updated.</p></div>
          {open.length ? <div className="delivery-grid">{open.map(s => <article className="delivery-card" key={s._id}>
            <Route load={s} />
            {s.delivery && <p>Delivery contact: {s.delivery.address} · {s.delivery.phone}</p>}
            <Form label={`Mark ${deliveryLabel(next[s.status])}`}
              submit={() => mutate("shipments/" + s._id + "/progress", { status: next[s.status] }, "PATCH")} />
          </article>)}</div> : <EmptyState icon={Truck} title="No active assignments"
            description="When a buyer accepts your quotation, their shipment appears here." />}
        </section>
        {history.length > 0 && <section className="delivery-section"><h2>Delivery history <span>{history.length}</span></h2>
          <div className="delivery-grid">{history.map(s => <article className="delivery-card" key={s._id}><Route load={s} /></article>)}</div>
        </section>}
      </>;
    }}</Resource>
  </>;
}

export default function Shipments({ user, driver, vehicle, updates = 0, go }) {
  if (driver) return <DriverDeliveries vehicle={vehicle} updates={updates} go={go} />;
  return <Resource path="shipments" updates={updates}>{({ shipments }, mutate) => <>
    <h2>Shipments · {shipments.length}</h2>
    <p>Request transport from My Orders after the supplier confirms stock. Tracking reflects carrier updates.</p>
    <div className="grid">{shipments.map(s => <article key={s._id}>
      <Route load={s} />
      {s.buyerId === user.id && s.status === "requested" && <>
        {!s.quotes.length && <p>Waiting for transporter quotations.</p>}
        {s.quotes.map(q => <div key={q._id}>
          <p>Transporter quotation · {q.vehicleType} · {rupees(q.amount)} · estimated {q.hours} hours</p>
          {q.total != null && <p>Accepting this quote changes the order total to <strong>{rupees(q.total)}</strong>.</p>}
          <Form label={"Accept freight at " + rupees(q.amount)}
            submit={() => mutate("shipments/" + s._id, { status: "assigned", quoteId: q._id }, "PATCH")} />
        </div>)}
      </>}
      {s.buyerId === user.id && ["assigned", "requested"].includes(s.status) &&
        <Form label="Cancel shipment" submit={() => mutate("shipments/" + s._id, { status: "cancelled" }, "PATCH")}>
          <small>Cancelling keeps the order confirmed and restores the original freight estimate.</small>
        </Form>}
    </article>)}</div>
  </>}</Resource>;
}
