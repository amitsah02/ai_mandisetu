import { useState } from "react";
import { ClipboardList, Eye, MapPin, Search, SearchX, SlidersHorizontal, Sprout, X } from "lucide-react";
import { Resource } from "./MarketUI";
import { kg, rupees } from "../services/units";
import { maxKg, toKg } from "../services/listingRules";
import Checkout from "./Checkout";
import { EmptyState } from "./AppLayout";
import DemoListings from "./DemoListings";
import CapitalMandis from "./CapitalMandis";
import LotPhoto from "./LotPhoto";

const perKg = item => item.price / kg[item.unit];
const blank = { commodity: "", mandi: "", quantity: "", unit: "quintal", maxPrice: "" };

function Lot({ item, buy, filters, order, onPlan }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(filters.quantity || item.minKg);
  const [unit, setUnit] = useState(filters.quantity ? filters.unit : "kg");
  const quantity = toKg(amount, unit);
  const valid = quantity >= item.minKg && quantity <= Math.min(item.availableKg, maxKg);
  const goodsPaise = Math.round(Math.round(item.price * 100) * quantity / kg[item.unit]);
  const total = (goodsPaise + Math.round(item.freight * 100)) / 100;
  return <article className="listing-card marketplace-lot">
    <LotPhoto commodity={item.commodity} image={item.image} seller={item.businessName} />
    <div className="marketplace-lot-content">
      <div className="listing-top">
        <div><h3>{item.commodity}</h3><span className="listing-sub">{[item.variety, item.grade && "Grade " + item.grade].filter(Boolean).join(" · ")}</span></div>
        <div className="listing-price"><strong>{rupees(item.price)}</strong><span>per {item.unit}</span></div>
      </div>
      <p className="listing-seller"><MapPin size={14} /> {item.mandi} · {item.businessName}</p>
      <dl className="listing-facts">
        <div><dt>Available</dt><dd>{item.availableKg.toLocaleString("en-IN")} kg</dd></div>
        <div><dt>Minimum order</dt><dd>{item.minKg.toLocaleString("en-IN")} kg</dd></div>
        <div><dt>Freight to {item.destination}</dt><dd>{rupees(item.freight)}</dd></div>
        <div><dt>Delivery</dt><dd>{item.deliveryDays ? `~${item.deliveryDays} days` : "Ask seller"}</dd></div>
      </dl>
      <p className="listing-updated">Updated {new Date(item.updatedAt).toLocaleString()}</p>
      {buy && <details onToggle={e => setOpen(e.currentTarget.open)}><summary>Place order</summary>
        <div className="order-row">
          <label>Quantity<input type="number" min="0" step="any" value={amount} onChange={e => setAmount(e.target.value)} /></label>
          <label>Unit<select value={unit} onChange={e => setUnit(e.target.value)}>
            {Object.keys(kg).map(u => <option key={u}>{u}</option>)}
          </select></label>
        </div>
        {open && valid && onPlan && <button type="button" className="btn btn-secondary" onClick={() => onPlan({
          commodity: item.commodity, amount: Number(amount), unit, grade: item.grade,
          destination: item.destination, days: item.deliveryDays
        })}>Compare in Planner</button>}
        {open && (valid && goodsPaise > 0 ? <Resource path="orders">{({ delivery }) =>
          <Checkout destination={item.destination} delivery={delivery} total={total}
            submit={contact => order(contact, {
              productId: item._id, kg: quantity, price: item.price, unit: item.unit,
              version: item.updatedAt, freight: item.freight
            })} />}</Resource> : <p>{valid ? "Choose a larger quantity." : "Choose a whole number of kg within the available range."}</p>)}
      </details>}
    </div>
  </article>;
}

// Commodity and mandi go to the API; quantity, price and sort refine returned lots locally.
export default function Catalog({ user, onPostRequirement, onSignIn, onPlan, initialCommodity }) {
  const [start] = useState(() => ({ ...blank, commodity: initialCommodity || new URLSearchParams(location.search).get("commodity") || "" }));
  const [draft, setDraft] = useState(start);
  const [filters, setFilters] = useState(start);
  const [sort, setSort] = useState("price");
  const [demo, setDemo] = useState(false);
  const [reserved, setReserved] = useState(null);
  const query = new URLSearchParams(Object.entries({ commodity: filters.commodity.trim(), mandi: filters.mandi.trim() })
    .filter(([, value]) => value)).toString();
  const filtered = Object.entries(filters).some(([key, value]) => key !== "unit" && String(value).trim());
  const change = event => setDraft({ ...draft, [event.target.name]: event.target.value });
  const clear = () => { setDraft(blank); setFilters(blank); setReserved(null); setDemo(false); };

  const requirementAction = onPostRequirement
    ? <button type="button" className="btn btn-primary" onClick={onPostRequirement}><ClipboardList size={16} /> Post a purchase requirement</button>
    : onSignIn && <button type="button" className="btn btn-primary" onClick={onSignIn}>Sign in to post a requirement</button>;

  return <div className="marketplace-shell">
    <form className="marketplace-search" role="search" id="marketplace-search"
      onSubmit={event => { event.preventDefault(); setFilters(draft); setDemo(false); setReserved(null); }}>
      <label htmlFor="marketplace-commodity">Commodity</label>
      <div className="marketplace-search-row">
        <input id="marketplace-commodity" name="commodity" value={draft.commodity} onChange={change}
          placeholder="Search wholesale produce, e.g. potato or wheat" maxLength={150} />
        <button type="submit" className="btn btn-primary"><Search size={18} /> Search listings</button>
      </div>
    </form>

    <CapitalMandis onSearch={(mandi, commodity) => {
      const next = { ...draft, mandi, commodity };
      setDraft(next);
      setFilters(next);
      setDemo(false);
      setReserved(null);
    }} />
    <div className="marketplace-body">
      <aside className="marketplace-sidebar" aria-label="Marketplace filters">
        <div className="marketplace-filter-head"><SlidersHorizontal size={18} /><h2>Filter lots</h2></div>
        <div className="marketplace-filter-fields">
          <label>Mandi location<input form="marketplace-search" name="mandi" value={draft.mandi} onChange={change}
            placeholder="e.g. Patna" maxLength={150} /></label>
          <label>Quantity needed
            <span className="input-group">
              <input form="marketplace-search" name="quantity" type="number" min="0" step="any" value={draft.quantity} onChange={change} placeholder="Any" />
              <select form="marketplace-search" name="unit" value={draft.unit} onChange={change} aria-label="Quantity unit">
                {Object.keys(kg).map(u => <option key={u}>{u}</option>)}
              </select>
            </span>
          </label>
          <label>Max price (₹/kg)<input form="marketplace-search" name="maxPrice" type="number" min="0" step="any"
            value={draft.maxPrice} onChange={change} placeholder="Any" /></label>
        </div>
        <div className="marketplace-filter-actions">
          <button type="submit" form="marketplace-search" className="btn btn-secondary">Apply filters</button>
          {filtered && <button type="button" className="btn btn-ghost" onClick={clear}><X size={16} /> Clear</button>}
        </div>
        <p className="marketplace-filter-note">Prices are seller asking prices. Freight and minimum order are shown on each lot.</p>
      </aside>

      <div className="marketplace-results">
        <Resource path={"products?" + query}>{({ products }, mutate) => {
          const needKg = toKg(filters.quantity, filters.unit);
          if (filters.quantity && (!needKg || needKg > maxKg)) return <p role="alert">Choose a whole number of kg from 1 to 10 million.</p>;
          const maxPrice = filters.maxPrice === "" ? Infinity : Number(filters.maxPrice);
          const lots = products.filter(item => (!needKg || (item.minKg <= needKg && item.availableKg >= needKg)) && perKg(item) <= maxPrice)
            .sort((a, b) => sort === "recent" ? new Date(b.updatedAt) - new Date(a.updatedAt) : perKg(a) - perKg(b));
          async function order(contact, line) {
            await mutate("orders", { ...contact, lines: [line] });
            setReserved(line.productId);
          }
          return <>
            {reserved && !lots.some(item => item._id === reserved) &&
              <p className="notice" role="status">Stock reserved. See My Orders for seller confirmation.</p>}
            <div className="marketplace-results-head">
              <div><h2>Available wholesale lots</h2><p><strong>{lots.length} available lots</strong> · {sort === "price" ? "lowest asking price per kg first" : "recently updated first"}</p></div>
              <label>Sort by <select value={sort} onChange={event => setSort(event.target.value)}>
                <option value="price">Price: low to high</option><option value="recent">Recently updated</option>
              </select></label>
            </div>
            {!user && <p className="muted marketplace-signin">Sign in to place a wholesale order.</p>}
            {lots.length > 0 && <div className="listing-grid marketplace-listing-grid">
              {lots.map(item => <Lot key={[item._id, filters.quantity, filters.unit].join(":")} item={item} filters={filters}
                buy={user && user.id !== item.sellerId} order={order} onPlan={onPlan} />)}
            </div>}
            {!lots.length && !demo && (filtered
              ? <EmptyState icon={SearchX} title="No lots match these filters"
                description="Try another commodity, mandi or quantity. You can also post a requirement and let approved sellers quote."
                action={<div className="empty-actions"><button type="button" className="btn btn-secondary" onClick={clear}>Clear filters</button>{requirementAction}</div>} />
              : <EmptyState icon={Sprout} title="No lots are listed right now"
                description="Approved sellers haven’t published stock yet. Post a purchase requirement with quantity, grade and delivery city — sellers can quote on it as soon as they join."
                action={<div className="empty-actions">{requirementAction}
                  {import.meta.env.DEV && <button type="button" className="btn btn-ghost" onClick={() => setDemo(true)}><Eye size={16} /> Preview listing layout</button>}</div>} />)}
            {import.meta.env.DEV && !lots.length && demo && <DemoListings onClose={() => setDemo(false)} />}
          </>;
        }}</Resource>
      </div>
    </div>
  </div>;
}
