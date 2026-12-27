import { useState } from "react";
import { Boxes, PackagePlus, Search } from "lucide-react";
import Voice from "./Voice";
import { Form, Resource } from "./MarketUI";
import { EmptyState, PageHeader, StatusBadge } from "./AppLayout";
import { StatCard } from "./DashboardParts";
import { rupees } from "../services/units";
import { isLowStock } from "../services/listingRules";
import ImageLinkField from "./ImageLinkField";
import LotPhoto from "./LotPhoto";

const fields = {
  commodity: "Commodity", variety: "Variety", grade: "Grade", price: ["Price (₹)", "number"],
  unit: ["Price per", ["kg", "quintal", "tonne"]], minKg: ["Minimum order (kg)", "number"],
  destination: "Delivery city or district", freight: ["Estimated freight per load (₹)", "number"],
  deliveryDays: ["Delivery days", "number"]
};
const total = (products, key) => products.reduce((sum, item) => sum + (item[key] || 0), 0);
const weight = kg => `${kg.toLocaleString("en-IN")} kg`;

function StockForm({ submit }) {
  const [transcript, setTranscript] = useState("");
  const line = transcript.toLowerCase().replace(/[०-९]/g, n => String(n.charCodeAt(0) - 2406));
  const amount = line.match(/\d+(?:\.\d+)?/);
  const unit = /quintal|क्विंटल|क्विन्टल/.test(line) ? 100 : /ton|टन/.test(line) ? 1000 : 1;
  const kind = /sold|sale|बेच/.test(line) ? "offline" : /received|प्राप्त/.test(line) ? "receive" : "incoming";
  return <>
    <Voice onText={setTranscript} />
    {transcript && <p>{transcript} · Verify the quantity and movement before saving.</p>}
    <Form key={transcript} initial={{ kind, kg: amount ? Number(amount[0]) * unit : undefined }}
      fields={{ kind: ["Movement", ["incoming", "receive", "offline", "add", "remove"]], kg: ["Kilograms", "number"] }}
      label="Confirm movement" submit={submit} />
  </>;
}

function ProductRow({ product: p, movements, mutate }) {
  const url = "products/" + p._id;
  const pricing = { price: fields.price, freight: fields.freight, deliveryDays: fields.deliveryDays };
  const status = !p.active ? "Hidden" : p.availableKg < p.minKg ? "Below minimum" : isLowStock(p) ? "Low stock" : "Listed";
  return <article className="managed-product">
    <LotPhoto key={p.image} commodity={p.commodity} image={p.image} seller={p.businessName} />
    <div className="managed-product-body">
      <div className="managed-product-head"><div><h3>{p.commodity} · {p.variety}</h3><p className="muted">Grade {p.grade} · {p.mandi}</p></div><StatusBadge status={status} /></div>
      <strong>{rupees(p.price)}/{p.unit}</strong>
      <p className="muted">{weight(p.availableKg)} available · {weight(p.reservedKg)} reserved · minimum {weight(p.minKg)}</p>
      <div className="managed-actions">
        <details><summary>Record stock</summary>
          <p>Incoming stock stays separate until you select receive. Use offline to record a sale outside MandiSetu.</p>
          <StockForm submit={body => mutate(url + "/stock", body)} />
        </details>
        <details><summary>Edit listing</summary>
          <Form fields={p.reservedKg ? pricing : fields} initial={p} label="Save listing"
            submit={body => mutate(url, body, "PATCH")}>
            {!p.reservedKg && <ImageLinkField initial={p.image} commodity={p.commodity} />}
          </Form>
          <Form label={p.active ? "Hide listing" : "Show listing"} submit={() => mutate(url, { active: !p.active }, "PATCH")} />
          {!p.availableKg && !p.reservedKg && !p.incomingKg && <Form label="Archive empty listing" submit={() => mutate(url, {}, "DELETE")} />}
        </details>
        <details><summary>Movement history</summary>
          {movements.filter(m => m.productId === p._id).map(m =>
            <p key={m._id}>{new Date(m.createdAt).toLocaleString()} · {m.kind} {weight(m.kg)} → {weight(m.availableKg)} available</p>)}
        </details>
      </div>
    </div>
  </article>;
}

export default function Inventory({ onAdd, updates }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  return <Resource path="products/mine" updates={updates}>{({ products, movements }, mutate) => {
    const visible = products.filter(p => {
      const matches = [p.commodity, p.variety, p.grade, p.mandi].some(text => text?.toLowerCase().includes(search.trim().toLowerCase()));
      return matches && (filter === "all" || filter === "listed" && p.active && p.availableKg >= p.minKg
        || filter === "hidden" && !p.active || filter === "low" && p.active && isLowStock(p));
    });
    const groups = visible.reduce((result, product) => {
      const name = product.commodity || "Other";
      (result[name] ||= []).push(product);
      return result;
    }, Object.create(null));
    return <>
      <PageHeader eyebrow="SELLER INVENTORY" title="Manage products" description="Track your lots, update stock and manage what buyers can see."
        action={<button className="btn btn-primary" onClick={onAdd}><PackagePlus size={16} /> Add product</button>} />
      <div className="stat-grid inventory-stats">
        <StatCard icon={Boxes} label="Total stock" value={weight(total(products, "availableKg") + total(products, "reservedKg"))} note="Available + reserved" />
        <StatCard icon={Boxes} label="Available stock" value={weight(total(products, "availableKg"))} note="Across all lots" />
        <StatCard icon={Boxes} label="Reserved stock" value={weight(total(products, "reservedKg"))} note="Held for orders" />
        <StatCard icon={Boxes} label="Low-stock lots" value={products.filter(p => p.active && isLowStock(p)).length} note="Fewer than two minimum orders left" />
      </div>
      {products.length > 0 && <div className="inventory-filters">
        <label><Search size={17} /><input aria-label="Search products" type="search" placeholder="Search commodity, variety, grade or mandi" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <label><select aria-label="Filter products" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">All products</option><option value="listed">Listed</option><option value="low">Low stock</option><option value="hidden">Hidden</option>
        </select></label>
      </div>}
      {!products.length ? <EmptyState icon={PackagePlus} title="No products yet" description="Add your first wholesale lot to start managing inventory."
        action={<button className="btn btn-primary" onClick={onAdd}>Add product</button>} />
        : !visible.length ? <EmptyState icon={Search} title="No matching products" description="Try another search or filter." />
          : Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)).map(([commodity, lots]) =>
            <section className="inventory-group" key={commodity}>
              <h2>{commodity} <small>{lots.length} {lots.length === 1 ? "lot" : "lots"} · {weight(total(lots, "availableKg"))} available</small></h2>
              <div className="managed-grid">{lots.map(p => <ProductRow key={p._id} product={p} movements={movements} mutate={mutate} />)}</div>
            </section>)}
    </>;
  }}</Resource>;
}
