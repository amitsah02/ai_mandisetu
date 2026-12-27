import { Info, MapPin, X } from "lucide-react";
import LotPhoto from "./LotPhoto";

// Illustrative cards only, shown when the buyer asks to preview the layout.
// They are never mixed with real results and cannot be ordered.
const samples = [
  { commodity: "Potato", detail: "Jyoti · Grade A", mandi: "Sample mandi", lot: "Lot size in tonnes", price: "₹ —" },
  { commodity: "Wheat", detail: "Lokwan · FAQ", mandi: "Sample mandi", lot: "Lot size in quintals", price: "₹ —" },
  { commodity: "Onion", detail: "Red · 55 mm+", mandi: "Sample mandi", lot: "Lot size in tonnes", price: "₹ —" }
];

export default function DemoListings({ onClose }) {
  return <section className="demo-panel" aria-label="Demo listing preview">
    <div className="demo-banner">
      <Info size={18} />
      <p><strong>Demo preview — not real listings.</strong> This shows how seller lots will appear. No stock, prices or sellers are real, and these cards cannot be ordered.</p>
      <button type="button" className="btn btn-ghost" onClick={onClose}><X size={16} /> Close preview</button>
    </div>
    <div className="listing-grid">{samples.map(item => <article className="listing-card is-demo" key={item.commodity}>
      <span className="demo-tag">DEMO</span>
      <LotPhoto commodity={item.commodity} />
      <div className="listing-top">
        <div><h3>{item.commodity}</h3><span className="listing-sub">{item.detail}</span></div>
        <div className="listing-price"><strong>{item.price}</strong><span>per quintal</span></div>
      </div>
      <p className="listing-seller"><MapPin size={14} /> {item.mandi} · Seller business name</p>
      <dl className="listing-facts">
        <div><dt>Available</dt><dd>{item.lot}</dd></div>
        <div><dt>Minimum order</dt><dd>Set by seller</dd></div>
        <div><dt>Freight</dt><dd>Estimated per destination</dd></div>
        <div><dt>Delivery</dt><dd>Estimated days</dd></div>
      </dl>
    </article>)}</div>
  </section>;
}
