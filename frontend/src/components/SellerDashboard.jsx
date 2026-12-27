import { AlertTriangle, ArrowRight, Boxes, Clock, Lock, PackageCheck, PackagePlus, ShieldX, Store, Warehouse } from "lucide-react";
import { rupees } from "../services/units";
import { isLowStock } from "../services/listingRules";
import { useData } from "../services/useData";
import { EmptyState, PageHeader, StatusBadge } from "./AppLayout";
import { Panel, PanelBody, StatCard } from "./DashboardParts";

const weight = value => value >= 1000
  ? `${(value / 1000).toLocaleString("en-IN", { maximumFractionDigits: 3 })} t`
  : `${value.toLocaleString("en-IN")} kg`;
const label = status => String(status || "").replaceAll("_", " ");

// What a seller sees before approval. Publishing is not offered here.
const blocked = {
  pending: [Clock, "Your seller application is under review",
    "You can keep buying while the MandiSetu team reviews your business details. Listing products unlocks after approval."],
  rejected: [ShieldX, "Your seller application was not approved",
    "Product publishing is not available on this account. Contact support if you think the review needs another look."],
  suspended: [Lock, "Selling is suspended on this account",
    "Your listings are hidden from buyers and new listings can’t be published. Contact support to resolve the suspension."]
};

function SellerStatus({ status, seller, go }) {
  const [Icon, title, text] = blocked[status] || blocked.pending;
  return <>
    <PageHeader eyebrow="SELLER DASHBOARD" title="Seller dashboard" />
    <section className="panel-card seller-status">
      <span className="seller-status-icon"><Icon size={22} /></span>
      <div>
        <h2>{title}</h2>
        <p className="muted">{text}</p>
        {seller && <dl className="seller-status-facts">
          <div><dt>Business</dt><dd>{seller.businessName}</dd></div>
          <div><dt>Mandi</dt><dd>{seller.mandiLocation}</dd></div>
          <div><dt>Status</dt><dd><StatusBadge status={{ pending: "Under review", rejected: "Not approved", suspended: "Suspended" }[status] || status} /></dd></div>
        </dl>}
        <button className="btn btn-secondary" onClick={() => go("Applications")}>View application</button>
      </div>
    </section>
  </>;
}

export default function SellerDashboard({ status, seller, go, updates }) {
  if (status !== "approved") return <SellerStatus status={status} seller={seller} go={go} />;
  return <ApprovedDashboard seller={seller} go={go} updates={updates} />;
}

function ApprovedDashboard({ seller, go, updates }) {
  const stock = useData("products/mine", updates);
  const sales = useData("orders/sales", updates);
  const products = stock.data?.products || [];
  const orders = sales.data?.orders || [];
  const active = products.filter(p => p.active);
  const listed = active.filter(p => p.availableKg >= p.minKg).length;
  const incoming = orders.filter(o => ["reserved", "confirmed", "dispatched"].includes(o.status));
  const toConfirm = orders.filter(o => o.status === "reserved");
  const lowStock = active.filter(isLowStock)
    .sort((a, b) => a.availableKg / a.minKg - b.availableKg / b.minKg);
  const recent = [
    ...orders.map(o => ({ id: `order-${o._id}`, at: o.updatedAt || o.createdAt,
      text: `${o.commodity} order · ${label(o.status)} · ${o.kg.toLocaleString("en-IN")} kg` })),
    ...(stock.data?.movements || []).map(m => ({ id: `movement-${m._id}`, at: m.createdAt,
      text: `${products.find(p => p._id === m.productId)?.commodity || "Product"} stock · ${label(m.kind)} · ${m.kg.toLocaleString("en-IN")} kg` }))
  ].filter(item => item.at).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 5);
  const sum = key => products.reduce((total, p) => total + (p[key] || 0), 0);
  const count = (state, value) => state.loading ? "…" : state.failed ? "—" : value;
  const link = (text, page) => <button type="button" className="link-button" onClick={() => go(page)}>{text} <ArrowRight size={15} /></button>;

  return <>
    <PageHeader eyebrow="SELLER DASHBOARD" title={seller?.businessName || "Seller dashboard"}
      description={<>{seller?.mandiLocation && <>{seller.mandiLocation} · </>}<StatusBadge status="Approved" /></>}
      action={<><button className="btn btn-secondary" onClick={() => go("Inventory")}><Boxes size={16} /> Manage products</button>
        <button className="btn btn-primary" onClick={() => go("Add Product")}><PackagePlus size={16} /> Add product</button></>} />

    <div className="stat-grid">
      <StatCard icon={Store} label="Active listings" value={count(stock, listed)}
        note={products.length > listed ? `${products.length - listed} hidden or below minimum` : "Visible to buyers"} />
      <StatCard icon={Warehouse} label="Available stock" value={count(stock, weight(sum("availableKg")))} note={`Across ${products.length} ${products.length === 1 ? "lot" : "lots"}`} />
      <StatCard icon={PackageCheck} label="Reserved stock" value={count(stock, weight(sum("reservedKg")))} note="Held for buyer orders" />
      <StatCard icon={Clock} label="Pending orders" value={count(sales, toConfirm.length)}
        note={incoming.length > toConfirm.length ? `${incoming.length - toConfirm.length} confirmed or dispatched` : "Awaiting your confirmation"} />
    </div>

    <div className="overview-grid seller-grid">
      <Panel title="Incoming orders" className="span-2" action={orders.length > 0 && link("Manage in Sales", "Sales")}>
        <PanelBody state={sales} what="orders">
          {incoming.length ? <div className="table-wrap"><table className="data-table seller-orders">
            <thead><tr><th>Order</th><th>Commodity</th><th>Deliver to</th><th>Goods value</th><th>Status</th></tr></thead>
            <tbody>{incoming.slice(0, 6).map(o => <tr key={o._id}>
              <td className="mono">#{o._id.slice(-6)}</td>
              <td><strong>{o.commodity}</strong><small>{o.kg.toLocaleString("en-IN")} kg</small></td>
              <td>{o.destination}</td>
              <td>{rupees(o.goods)}</td>
              <td><StatusBadge status={label(o.status)} />
                {o.status === "reserved" && o.expiresAt && <small>Confirm by {new Date(o.expiresAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</small>}</td>
            </tr>)}</tbody>
          </table></div>
            : <EmptyState compact icon={Clock} title="No incoming orders"
              description="When a buyer orders one of your lots, it appears here. Reserved stock must be confirmed within 24 hours." />}
        </PanelBody>
      </Panel>

      <Panel title="Low-stock alerts">
        <PanelBody state={stock} what="stock">
          {lowStock.length ? <ul className="item-list">{lowStock.slice(0, 5).map(p => {
            const hidden = p.availableKg < p.minKg;
            return <li key={p._id}>
              <span><strong>{p.commodity} · {p.grade}</strong>
                <small>{p.availableKg.toLocaleString("en-IN")} kg left · minimum order {p.minKg.toLocaleString("en-IN")} kg</small></span>
              <StatusBadge status={hidden ? "Below minimum" : "Low stock"} />
            </li>;
          })}</ul>
            : <EmptyState compact icon={AlertTriangle} title={active.length ? "Stock levels are fine" : "No active listings"}
              description={active.length ? "Alerts appear when a lot has less than two minimum orders left. Below one, buyers can’t see it."
                : "Alerts appear here once you have active listings."} />}
          {lowStock.length > 0 && <p className="panel-foot">{link("Record stock in Inventory", "Inventory")}</p>}
        </PanelBody>
      </Panel>

      <Panel title="Recent activity" className="span-3">
        <PanelBody state={stock.failed || sales.failed ? { failed: true, retry: () => { stock.retry(); sales.retry(); } }
          : { loading: stock.loading || sales.loading }} what="activity">
          {recent.length ? <ul className="item-list">{recent.map(item => <li key={item.id}>
            <span><strong>{item.text}</strong><small>{new Date(item.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small></span>
          </li>)}</ul> : <EmptyState compact icon={Clock} title="No recent activity"
            description="Orders and stock movements appear here when they happen." />}
        </PanelBody>
      </Panel>

      <Panel title="Your listings" className="span-3" action={products.length > 0 && link("Manage products", "Inventory")}>
        <PanelBody state={stock} what="listings">
          {products.length ? <div className="table-wrap"><table className="data-table seller-listings">
            <thead><tr><th>Product</th><th>Asking price</th><th>Available</th><th>Reserved</th><th>Status</th></tr></thead>
            <tbody>{products.map(p => <tr key={p._id}>
              <td><strong>{p.commodity}</strong><small>{[p.variety, p.grade].filter(Boolean).join(" · ")}</small></td>
              <td>{rupees(p.price)}/{p.unit}</td>
              <td>{p.availableKg.toLocaleString("en-IN")} kg</td>
              <td>{p.reservedKg.toLocaleString("en-IN")} kg</td>
              <td><StatusBadge status={!p.active ? "Hidden" : p.availableKg < p.minKg ? "Below minimum" : "Listed"} /></td>
            </tr>)}</tbody>
          </table></div>
            : <EmptyState compact icon={PackagePlus} title="No listings yet"
              description="Add your first lot with quantity, grade and asking price. Buyers see it in the marketplace once published."
              action={<button className="btn btn-primary" onClick={() => go("Add Product")}><PackagePlus size={16} /> Add product</button>} />}
        </PanelBody>
      </Panel>
    </div>
  </>;
}
