import { ArrowRight, CheckCircle2, Clock3, LockKeyhole, MapPin, Package, ShieldX, Truck } from "lucide-react";
import { useData } from "../services/useData";
import { Applications } from "./Accounts";
import { EmptyState, PageHeader, StatusBadge } from "./AppLayout";
import { Panel, PanelBody, StatCard } from "./DashboardParts";
import DeliveryDetails from "./DeliveryDetails";
import { deliveryLabel } from "../services/deliveryStatus";

const blocked = {
  pending: [Clock3, "Application under review", "Your vehicle details are being reviewed. Delivery jobs unlock after approval."],
  rejected: [ShieldX, "Transporter application not approved", "Delivery jobs are not available for this account. Contact support about the review."],
  suspended: [LockKeyhole, "Transporter access suspended", "Quotations and delivery updates are unavailable. Contact support to resolve the suspension."]
};
const activeStatus = ["assigned", "picked_up", "in_transit"];
const date = value => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default function TransporterDashboard({ profile, go, refresh, updates }) {
  const status = profile.capabilities.transport.status;
  const vehicle = profile.transporter;
  if (status === "not_applied") return <>
    <PageHeader eyebrow="TRANSPORTER WORKSPACE" title="Become a transporter"
      description="Apply with your vehicle and service area to quote on delivery jobs." />
    <Applications profile={profile} only="transporter" refresh={refresh} />
  </>;
  if (status !== "approved") {
    const [Icon, title, description] = blocked[status] || blocked.pending;
    return <>
      <PageHeader eyebrow="TRANSPORTER WORKSPACE" title="Transporter dashboard" />
      <section className="panel-card seller-status"><span className="seller-status-icon"><Icon size={22} /></span>
        <div><h2>{title}</h2><p className="muted">{description}</p>
          {vehicle && <dl className="seller-status-facts">
            <div><dt>Vehicle</dt><dd>{vehicle.vehicleNumber}</dd></div>
            <div><dt>Service area</dt><dd>{vehicle.serviceArea}</dd></div>
            <div><dt>Status</dt><dd><StatusBadge status={status} /></dd></div>
          </dl>}
          <button className="btn btn-secondary" onClick={() => go("Applications")}>View application</button>
        </div>
      </section>
    </>;
  }
  return <ApprovedTransporter vehicle={vehicle} go={go} updates={updates} />;
}

function ApprovedTransporter({ vehicle, go, updates }) {
  const loads = useData("shipments/deliveries", updates);
  const available = loads.data?.available || [];
  const assigned = loads.data?.assigned || [];
  const active = assigned.filter(s => activeStatus.includes(s.status));
  const completed = assigned.filter(s => s.status === "delivered");
  const recent = assigned.flatMap(s => (s.history || []).map((event, index) => ({
    key: `${s._id}-${index}`, load: s, status: event.status, at: event.at
  }))).filter(item => item.at).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 5);
  const value = number => loads.loading ? "…" : loads.failed ? "—" : number;
  const open = <button className="btn btn-primary" onClick={() => go("Deliveries")}>Manage deliveries <ArrowRight size={16} /></button>;

  return <>
    <PageHeader eyebrow="TRANSPORTER WORKSPACE" title="Transporter dashboard"
      description="Delivery jobs that match your approved vehicle and service area." action={open} />
    <div className="stat-grid">
      <StatCard icon={Package} label="Available jobs" value={value(available.length)} note="Eligible requests awaiting quotes" />
      <StatCard icon={Truck} label="Assigned shipments" value={value(assigned.length)} note="All loads assigned to you, including completed" />
      <StatCard icon={MapPin} label="Active deliveries" value={value(active.length)} note="Assigned, picked up or in transit" />
      <StatCard icon={CheckCircle2} label="Completed deliveries" value={value(completed.length)} note="Marked delivered" />
    </div>
    <div className="overview-grid transporter-grid">
      <Panel title="Your vehicle" className="span-2" action={<button type="button" className="link-button" onClick={() => go("Applications")}>Vehicle details <ArrowRight size={15} /></button>}>
        <dl className="transporter-facts">
          <div><dt>Registration</dt><dd>{vehicle?.vehicleNumber || "Not provided"}</dd></div>
          <div><dt>Vehicle type</dt><dd>{vehicle?.vehicleType || "Not provided"}</dd></div>
          <div><dt>Capacity</dt><dd>{vehicle?.capacityKg != null ? `${vehicle.capacityKg.toLocaleString("en-IN")} kg` : "Not provided"}</dd></div>
          <div><dt>Service area</dt><dd>{vehicle?.serviceArea || "Not provided"}</dd></div>
        </dl>
      </Panel>
      <Panel title="Delivery status">
        <PanelBody state={loads} what="deliveries">
          {active.length ? <ul className="item-list">{active.slice(0, 4).map(s => <li key={s._id}>
            <span><strong>{s.commodity} · {s.mandi} → {s.destination}</strong><small>Shipment #{s._id.slice(-6)}</small></span>
            <StatusBadge status={deliveryLabel(s.status)} />
          </li>)}</ul> : <EmptyState compact icon={Truck} title="No active deliveries" description="Assigned shipments appear here." />}
        </PanelBody>
      </Panel>
      <Panel title="Matching requests" className="span-2" action={available.length > 0 && <button type="button" className="link-button" onClick={() => go("Deliveries")}>View jobs <ArrowRight size={15} /></button>}>
        <PanelBody state={loads} what="jobs">
          {available.length ? <ul className="item-list">{available.slice(0, 4).map(s => <li key={s._id}>
            <DeliveryDetails load={s} compact />
            <StatusBadge status={s.mine != null ? "Quoted" : "Open"} />
          </li>)}</ul> : <EmptyState compact icon={Package} title="No matching requests" description="New requests in your service area and vehicle capacity appear here." />}
        </PanelBody>
      </Panel>
      <Panel title="Recent delivery activity" className="span-3">
        <PanelBody state={loads} what="activity">
          {recent.length ? <ul className="item-list">{recent.map(item => <li key={item.key}>
            <span><strong>{item.load.commodity} · {deliveryLabel(item.status)}</strong><small>Shipment #{item.load._id.slice(-6)} · {date(item.at)}</small></span>
          </li>)}</ul> : <EmptyState compact icon={Clock3} title="No delivery activity yet" description="Your shipment updates appear here." />}
        </PanelBody>
      </Panel>
    </div>
  </>;
}
