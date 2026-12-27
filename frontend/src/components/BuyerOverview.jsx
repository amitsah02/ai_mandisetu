import { ArrowRight, ClipboardList, MessageSquareText, Package, Search, ShoppingBag, Sparkles, Store, Truck } from "lucide-react";
import { rupees } from "../services/units";
import { EmptyState, PageHeader, StatusBadge } from "./AppLayout";
import { Panel, PanelBody, StatCard } from "./DashboardParts";
import { useData } from "../services/useData";

const label = status => String(status || "unknown").replaceAll("_", " ");

export default function BuyerOverview({ name, buyerId, roles, go, updates }) {
  const orders = useData("orders", updates);
  const demand = useData("orders/requirements");
  const shipments = useData("shipments", updates);
  const orderList = orders.data?.orders || [];
  const requirements = demand.data?.requirements || [];
  const open = requirements.filter(r => r.status === "open");
  const active = orderList.filter(o => ["reserved", "confirmed", "dispatched"].includes(o.status));
  const deliveries = (shipments.data?.shipments || []).filter(s => s.buyerId === buyerId && s.status !== "cancelled");
  const moving = deliveries.filter(s => s.status !== "delivered");
  const count = (state, value) => state.loading ? "…" : state.failed ? "—" : value;
  const first = name?.split(" ")[0] || "there";
  const link = (text, page) => <button type="button" className="link-button" onClick={() => go(page)}>{text} <ArrowRight size={15} /></button>;

  return <>
    <PageHeader eyebrow="BUYER OVERVIEW" title={`Welcome back, ${first}`}
      description="Source produce, compare seller quotations and track deliveries from one workspace."
      action={<><button className="btn btn-secondary" onClick={() => go("Purchase Requirements")}><ClipboardList size={16} /> Post requirement</button>
        <button className="btn btn-primary" onClick={() => go("Marketplace")}><Search size={16} /> Browse lots</button></>} />

    <div className="stat-grid">
      <StatCard icon={ClipboardList} label="Open requirements" value={count(demand, open.length)} note="Accepting seller bids" />
      <StatCard icon={Package} label="Orders in progress" value={count(orders, active.length)} note="Reserved to dispatched" />
      <StatCard icon={Truck} label="Active shipments" value={count(shipments, moving.length)} note="Requested or in transit" />
      <StatCard icon={ShoppingBag} label="Delivered orders" value={count(orders, orderList.filter(o => o.status === "delivered").length)} note="Completed purchases" />
    </div>

    <nav className="start-strip" aria-label="Main buying actions">
      {[[Search, "Browse lots", "Search listed stock by commodity and mandi", "Marketplace"],
        [ClipboardList, "Post requirement", "Collect quotations from several sellers", "Purchase Requirements"],
        [Sparkles, "Smart procurement", "Compare landed cost across sellers", "Smart Procurement"]]
        .map(([Icon, title, text, page]) => <button type="button" key={title} className="start-step" onClick={() => go(page)}>
          <Icon size={20} /><span><strong>{title}</strong><small>{text}</small></span><ArrowRight size={16} />
        </button>)}
    </nav>

    <div className="overview-grid">
      <Panel title="Recent orders" className="span-2" action={orderList.length > 0 && link("View all", "My Orders")}>
        <PanelBody state={orders} what="orders">
          {orderList.length ? <div className="table-wrap"><table className="data-table">
            <thead><tr><th>Order</th><th>Commodity</th><th>Route</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>{orderList.slice(0, 5).map(o => <tr key={o._id}><td className="mono">#{o._id.slice(-6)}</td>
              <td><strong>{o.commodity}</strong><small>{o.kg.toLocaleString("en-IN")} kg</small></td><td>{o.mandi} → {o.destination}</td>
              <td>{rupees(o.total)}</td><td><StatusBadge status={label(o.status)} /></td></tr>)}</tbody>
          </table></div>
            : <EmptyState compact icon={Package} title="No orders yet"
              description="When you order a listed lot or accept a seller’s quotation, it appears here with confirmation and delivery status."
              action={link("Browse listed lots", "Marketplace")} />}
        </PanelBody>
      </Panel>

      <Panel title="Purchase requirements" action={requirements.length > 0 && link("Manage", "Purchase Requirements")}>
        <PanelBody state={demand} what="requirements">
          {open.length ? <ul className="item-list">{open.slice(0, 4).map(r => {
            const bids = demand.data.bids.filter(b => b.requirementId === r._id).length;
            return <li key={r._id}><span><strong>{r.commodity} · {r.grade}</strong><small>{r.kg.toLocaleString("en-IN")} kg to {r.destination}</small></span>
              <span className="item-meta">{bids} {bids === 1 ? "bid" : "bids"}<small>closes {new Date(r.deadline).toLocaleDateString()}</small></span></li>;
          })}</ul>
            : <EmptyState compact icon={ClipboardList} title="No open requirements"
              description={requirements.length
                ? `${requirements.length} earlier ${requirements.length === 1 ? "requirement is" : "requirements are"} closed. Post a new one to collect fresh quotations.`
                : "Post quantity, grade, delivery city and a bid deadline. Approved sellers quote against it."}
              action={link("Post a requirement", "Purchase Requirements")} />}
        </PanelBody>
      </Panel>

      <Panel title="Delivery status" action={deliveries.length > 0 && link("Logistics", "Logistics")}>
        <PanelBody state={shipments} what="shipments">
          {deliveries.length ? <ul className="item-list">{deliveries.slice(0, 4).map(s => <li key={s._id}>
            <span><strong>{s.mandi} → {s.destination}</strong>
              <small>{s.commodity} · {s.kg.toLocaleString("en-IN")} kg · Shipment #{s._id.slice(-6)}</small>
              {s.vehicleNumber && <small>{s.vehicleNumber} · Accepted freight {rupees(s.price)}</small>}
              {s.total != null && <small>Order total {rupees(s.total)}</small>}
            </span><StatusBadge status={label(s.status)} /></li>)}</ul>
            : <EmptyState compact icon={Truck} title="No active shipments"
              description="After a seller confirms stock, request freight quotes from My Orders." />}
        </PanelBody>
      </Panel>

      <Panel title="Procurement tools">
        <ul className="tool-list">
          <li><Sparkles size={18} /><span><strong>Smart procurement</strong><small>Ranks seller combinations by estimated landed cost.</small></span>{link("Open", "Smart Procurement")}</li>
          <li><Store size={18} /><span><strong>Suppliers</strong><small>Sellers with active lots, grouped by mandi.</small></span>{link("Open", "Suppliers")}</li>
          <li><MessageSquareText size={18} /><span><strong>AI assistant</strong><small>Turn a plain-language need into a draft requirement.</small></span>{link("Open", "AI Assistant")}</li>
        </ul>
      </Panel>

      <Panel title="Account capabilities" action={link("Manage", "Profile")}>
        <ul className="access-list compact">{roles.map(([Icon, title, status]) =>
          <li key={title}><Icon size={17} /><span>{title}</span><StatusBadge status={status} /></li>)}</ul>
      </Panel>
    </div>
  </>;
}
