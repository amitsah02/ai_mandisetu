import { MapPin, Store } from "lucide-react";
import { Resource } from "./MarketUI";
import { EmptyState } from "./AppLayout";

// Groups listed lots by seller so buyers can see who is actively supplying.
export default function Suppliers({ onBrowse }) {
  return <Resource path="products">{({ products }) => {
    const sellers = {};
    for (const lot of products) {
      const key = lot.sellerId || lot.businessName;
      sellers[key] ||= { name: lot.businessName, mandis: new Set(), commodities: new Set(), lots: 0, kg: 0 };
      sellers[key].mandis.add(lot.mandi);
      sellers[key].commodities.add(lot.commodity);
      sellers[key].lots += 1;
      sellers[key].kg += lot.availableKg || 0;
    }
    const list = Object.values(sellers).sort((a, b) => b.lots - a.lots);
    if (!list.length) return <EmptyState icon={Store} title="No active suppliers yet"
      description="Approved sellers appear here once they list stock on the marketplace." />;
    return <>
      <p className="muted">{list.length} {list.length === 1 ? "seller has" : "sellers have"} active lots. Supplier details come from their marketplace listings.</p>
      <div className="supplier-grid">{list.map(s => <article className="supplier-card" key={s.name}>
        <div className="supplier-head"><span className="supplier-initial">{s.name?.charAt(0)}</span>
          <div><h3>{s.name}</h3><small><MapPin size={13} /> {[...s.mandis].join(", ")}</small></div></div>
        <div className="tag-row">{[...s.commodities].slice(0, 5).map(c => <span className="tag" key={c}>{c}</span>)}</div>
        <dl className="supplier-facts"><div><dt>Active lots</dt><dd>{s.lots}</dd></div><div><dt>Available</dt><dd>{s.kg.toLocaleString("en-IN")} kg</dd></div></dl>
        <button className="btn btn-secondary btn-block" onClick={onBrowse}>View lots in marketplace</button>
      </article>)}</div>
    </>;
  }}</Resource>;
}
