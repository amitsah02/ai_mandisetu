import { useEffect, useState } from "react";
import { ClipboardCheck, Package, ShoppingBag, Store, Truck, Users } from "lucide-react";
import { api, explain } from "../services/api";
import { EmptyState, PageHeader, StatusBadge } from "./AppLayout";
import { Panel, StatCard } from "./DashboardParts";
import { Resource } from "./MarketUI";
import { rupees } from "../services/units";
import { deliveryLabel } from "../services/deliveryStatus";

const titles = {
  Admin: "Admin overview", "Admin Applications": "Applications", "Admin Users": "Users",
  "Admin Products": "Products", "Admin Orders": "Orders", "Admin Shipments": "Shipments"
};
const number = value => value.toLocaleString("en-IN");
const date = value => value ? new Date(value).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "Not recorded";
const name = (users, id) => users.find(user => String(user._id) === String(id));
const decisions = {
  pending: ["approved", "rejected"], approved: ["suspended"],
  suspended: ["approved"], rejected: ["approved"]
};
const directories = { "Admin Products": "products", "Admin Orders": "orders", "Admin Shipments": "shipments" };
const count = rows => rows.reduce((total, row) => total + row.count, 0);
const decisionLabels = { approved: "Approve", rejected: "Reject", suspended: "Suspend" };

function openConfirmation(dialog) {
  if (dialog.showModal) dialog.showModal();
  else dialog.open = true;
  return () => dialog.close?.();
}

export default function AdminWorkspace({ page, adminId, go, updates, onSignOut }) {
  const [state, setState] = useState({ loading: true });
  const [version, setVersion] = useState(0);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("pending");
  const [search, setSearch] = useState("");
  const [userStatus, setUserStatus] = useState("all");
  const [capability, setCapability] = useState("all");

  useEffect(() => {
    let active = true;
    api("admin/overview").then(data => { if (active) setState({ data }); })
      .catch(error => { if (active) setState({ error }); });
    return () => { active = false; };
  }, [page, version, updates]);

  async function confirm() {
    if (!pending || busy) return;
    setBusy(true);
    setActionError("");
    try {
      await api(pending.path, pending.body, undefined, "PATCH");
      setPending(null);
      setState({ loading: true });
      setVersion(n => n + 1);
    } catch (error) {
      if (error.status === 401 || error.status === 403) { setPending(null); setState({ error }); }
      else {
        setActionError(error.detail || explain(error));
        if (error.status === 409) setVersion(n => n + 1);
      }
    } finally {
      setBusy(false);
    }
  }

  const title = titles[page] || titles.Admin;
  const data = state.data;
  const users = data?.users || [];
  const sellers = data?.sellers || [];
  const transporters = data?.transporters || [];
  const orders = data?.orders || [];
  const shipments = data?.shipments;
  const activity = data?.activity || [];
  const allApplications = [...sellers.map(app => ({ ...app, type: "seller" })),
    ...transporters.map(app => ({ ...app, type: "transporter" }))];
  const pendingCount = allApplications.filter(app => app.status === "pending").length;
  const activeAccounts = new Set(users.filter(user => user.isActive).map(user => user._id));
  const activeCount = profiles => profiles.filter(p => activeAccounts.has(p.userId)).length;
  const matching = allApplications.filter(app => (type === "all" || app.type === type) && (status === "all" || app.status === status));
  const approvedSellers = sellers.filter(p => p.status === "approved");
  const approvedTransporters = transporters.filter(p => p.status === "approved");
  const filteredUsers = users.filter(user => `${user.name} ${user.email}`.toLowerCase().includes(search.trim().toLowerCase()) &&
    (userStatus === "all" || (user.isActive ? "active" : "inactive") === userStatus) &&
    (capability === "all" || capability === "admin" && user.isAdmin || capability === "seller" && sellers.some(p => String(p.userId) === String(user._id)) ||
      capability === "transporter" && transporters.some(p => String(p.userId) === String(user._id))));
  const action = (label, target) => <button type="button" className="link-button" onClick={() => go(target)}>{label} →</button>;

  return <>
    <PageHeader eyebrow="ADMINISTRATION" title={title} description="Review applications and monitor marketplace activity."
      action={data && <button className="btn btn-secondary" onClick={() => setVersion(n => n + 1)}>Refresh</button>} />
    {state.loading && <p role="status" className="panel-card">Loading admin overview…</p>}
    {state.error && <section className="panel-card" role="alert">
      <h2>{[401, 403].includes(state.error.status) ? "Admin access unavailable" : "Couldn’t load admin data"}</h2>
      <p>{[401, 403].includes(state.error.status) ? "Your session or admin permission is no longer valid." : state.error.detail || explain(state.error)}</p>
      <button className="btn btn-secondary" onClick={state.error.status === 401 ? () => onSignOut("Please sign in again.") : () => { setState({ loading: true }); setVersion(n => n + 1); }}>
        {state.error.status === 401 ? "Sign in again" : "Retry"}</button>
    </section>}
    {data && <>
      {page === "Admin" && <>
        <div className="stat-grid admin-stats">
          <StatCard icon={Users} label="Total users" value={number(users.length)} note="All account states" />
          <StatCard icon={ClipboardCheck} label="Pending sellers" value={number(sellers.filter(p => p.status === "pending").length)} note="Awaiting review" />
          <StatCard icon={ClipboardCheck} label="Pending transporters" value={number(transporters.filter(p => p.status === "pending").length)} note="Awaiting review" />
          <StatCard icon={Store} label="Active sellers" value={number(activeCount(approvedSellers))}
            note={number(approvedSellers.length) + " approved profiles"} />
          <StatCard icon={Truck} label="Active transporters" value={number(activeCount(approvedTransporters))}
            note={number(approvedTransporters.length) + " approved profiles"} />
          <StatCard icon={Package} label="Active listing records" value={number(data.listings)}
            note={data.visibleListings == null ? "Visibility unavailable" : number(data.visibleListings) + " visible to buyers"} />
          <StatCard icon={ShoppingBag} label="Total orders" value={number(count(orders))} note="All order statuses" />
          <StatCard icon={Truck} label="Total shipments" value={shipments ? number(count(shipments)) : "—"} note="All shipment statuses" />
        </div>
        <div className="overview-grid admin-grid">
          <Panel title={`Pending applications · ${number(pendingCount)}`} action={action("Review applications", "Admin Applications")}>
            {pendingCount ? <ul className="item-list">{allApplications.filter(app => app.status === "pending").slice(0, 5).map(app =>
              <li key={app.type + app._id}><span><strong>{app.businessName || app.vehicleNumber}</strong><small>{app.type} · {name(users, app.userId)?.email || "Account unavailable"}</small></span></li>)}</ul>
              : <EmptyState compact title="No pending applications" description="New applications will appear here." />}
          </Panel>
          <Panel title="Orders by status" className="span-2" action={action("View orders", "Admin Orders")}>
            {orders.length ? <ul className="item-list">{orders.map(row => <li key={row._id}>
              <span><StatusBadge status={row._id} /></span><strong>{number(row.count)}</strong>
            </li>)}</ul> : <EmptyState compact title="No orders yet" description="Order totals appear here as marketplace activity begins." />}
          </Panel>
          <Panel title="Recent marketplace activity" className="span-3" action={action("View orders", "Admin Orders")}>
            <Activity activity={activity} />
          </Panel>
          <Panel title="Shipment status" className="span-3" action={action("View shipments", "Admin Shipments")}>
            {!shipments ? <p>Shipment counts unavailable.</p> : shipments.length ? <ul className="item-list">{shipments.map(row => <li key={row._id}>
              <StatusBadge status={deliveryLabel(row._id)} /><strong>{number(row.count)}</strong>
            </li>)}</ul> : <EmptyState compact title="No shipments yet" description="Delivery requests appear here after confirmation." />}
          </Panel>
        </div>
      </>}
      {page === "Admin Applications" && <>
        <div className="admin-filters"><label>Application type <select value={type} onChange={e => setType(e.target.value)}>
          <option value="all">All types</option><option value="seller">Sellers</option><option value="transporter">Transporters</option>
        </select></label><label>Status <select value={status} onChange={e => setStatus(e.target.value)}>
          <option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option>
          <option value="rejected">Rejected</option><option value="suspended">Suspended</option>
        </select></label></div>
        {matching.length ?
          <div className="admin-card-grid">{matching.map(app => <article className="panel-card admin-record" key={app.type + app._id}>
              <div className="admin-record-head"><div><span className="eyebrow">{app.type.toUpperCase()}</span><h2>{app.businessName || app.vehicleNumber}</h2></div><StatusBadge status={app.status} /></div>
              <p className="muted">{name(users, app.userId)?.name || "Account unavailable"} · {name(users, app.userId)?.email || "Email unavailable"}</p>
              <dl className="admin-detail-list">{(app.type === "seller" ? [
                ["Mandi", app.mandiLocation], ["Business address", app.businessAddress], ["Verification reference", app.verification]
              ] : [["Vehicle type", app.vehicleType], ["Capacity", app.capacityKg != null && `${number(app.capacityKg)} kg`],
                ["Service area", app.serviceArea], ["Rate per km", app.chargePerKm != null && `₹${app.chargePerKm}`]])
                .filter(([, value]) => value).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
                <div><dt>Applied</dt><dd>{date(app.createdAt)}</dd></div>
                {app.reviewedAt && <div><dt>Last reviewed</dt><dd>{date(app.reviewedAt)}</dd></div>}
              </dl>
              {app.userId === adminId ? <p className="muted">Another administrator must review your application.</p> :
              <div className="admin-actions">{decisions[app.status].map(next =>
                <button type="button" key={next} className="btn btn-secondary" onClick={() => { setActionError(""); setPending({
                  path: `admin/applications/${app.type}/${app._id}`, body: { status: next, expectedStatus: app.status },
                  text: `${decisionLabels[next]} ${app.type} application for ${app.businessName || app.vehicleNumber}?`
                }); }}>{decisionLabels[next]}</button>)}</div>}
            </article>)}</div> : <EmptyState title="No matching applications" description="Try another type or status filter." />}
      </>}
      {page === "Admin Users" && <>
        <div className="admin-filters"><label>Search users <input type="search" placeholder="Name or email" value={search} onChange={e => setSearch(e.target.value)} /></label>
          <label>Account status <select value={userStatus} onChange={e => setUserStatus(e.target.value)}>
            <option value="all">All accounts</option><option value="active">Active</option><option value="inactive">Inactive</option>
          </select></label><label>Capability <select value={capability} onChange={e => setCapability(e.target.value)}>
            <option value="all">All capabilities</option><option value="seller">Seller applicants</option>
            <option value="transporter">Transporter applicants</option><option value="admin">Administrators</option>
          </select></label></div>
        <div className="admin-card-grid">{filteredUsers.map(user => {
          const seller = sellers.find(p => String(p.userId) === String(user._id));
          const transporter = transporters.find(p => String(p.userId) === String(user._id));
          return <article className="panel-card admin-record" key={user._id}>
            <div className="admin-record-head"><div><h2>{user.name}</h2><p className="muted">{user.email}</p></div><StatusBadge status={user.isActive ? "Active" : "Inactive"} /></div>
            <dl className="admin-detail-list"><div><dt>Seller</dt><dd>{seller?.status || "Not applied"}</dd></div>
              <div><dt>Transporter</dt><dd>{transporter?.status || "Not applied"}</dd></div>
              <div><dt>Joined</dt><dd>{date(user.createdAt)}</dd></div></dl>
            {user.isAdmin ? <p className="muted">Administrator · access changes unavailable</p> :
              <button className="btn btn-secondary" onClick={() => { setActionError(""); setPending({ path: `admin/users/${user._id}`,
                body: { isActive: !user.isActive }, text: `${user.isActive ? "Deactivate" : "Reactivate"} account for ${user.name}?` }); }}>
                {user.isActive ? "Deactivate account" : "Reactivate account"}</button>}
          </article>;
        })}</div>
        {!filteredUsers.length && <EmptyState title="No matching users" description="Try another name, email or account status." />}
      </>}
      {page === "Admin Products" && <p className="muted">Government mandi reference prices are separate from seller asking prices.</p>}
      {page === "Admin Orders" && <>
        <Panel title="Orders by status"><div className="table-wrap"><table className="data-table"><thead><tr><th>Status</th><th>Orders</th></tr></thead>
          <tbody>{orders.map(row => <tr key={row._id}><td><StatusBadge status={row._id} /></td><td>{number(row.count)}</td></tr>)}</tbody></table></div>
          {!orders.length && <EmptyState compact title="No orders yet" description="There are no order records to summarize." />}
        </Panel>
      </>}
      {directories[page] && <Directory key={page} kind={directories[page]} users={users} updates={updates + version} />}
    </>}
    {pending && data && <dialog ref={openConfirmation} className="panel-card admin-confirm" role="alertdialog"
      aria-modal="true" aria-labelledby="admin-confirm-title" aria-describedby="admin-confirm-text"
      onCancel={event => { if (busy) event.preventDefault(); else setPending(null); }}>
      <h2 id="admin-confirm-title">Confirm change</h2><p id="admin-confirm-text">{pending.text}</p>
      {actionError && <p role="alert" className="error">{actionError}</p>}
      <div className="page-action"><button className="btn btn-secondary" disabled={busy} onClick={() => setPending(null)}>Cancel</button>
        <button className="btn btn-primary" disabled={busy} onClick={confirm}>{busy ? "Saving…" : "Confirm change"}</button></div>
    </dialog>}
  </>;
}

function Directory({ kind, users, updates }) {
  const [page, setPage] = useState(1);
  return <Resource path={`admin/${kind}?page=${page}`} updates={updates}>{data => <>
    <p className="muted">{number(data.total)} {kind}</p>
    {data[kind].length ? <div className="admin-card-grid">{data[kind].map(row =>
      <article className="panel-card admin-record" key={row._id}>
        <div className="admin-record-head"><h2>{row.commodity} · #{row._id.slice(-6)}</h2>
          <StatusBadge status={row.visibility || deliveryLabel(row.status)} /></div>
        {kind === "products" ? <>
          <p>{row.businessName} · {row.mandi}</p>
          <p>Asking price {rupees(row.price)}/{row.unit}</p>
          <p>{number(row.availableKg)} kg available · Minimum {number(row.minKg)} kg</p>
        </> : <>
          <p>{row.mandi} → {row.destination} · {number(row.kg)} kg</p>
          {kind === "orders" ? <>
            <p>{row.businessName} · Order total {rupees(row.total)}</p>
            <p>Goods {rupees(row.goods)} · Freight {rupees(row.freight)}</p>
            {row.shipmentId && <p>Shipment #{row.shipmentId.slice(-6)}</p>}
          </> : <>
            <p>Order #{row.orderId.slice(-6)}</p>
            {row.driverId && <p>{name(users, row.driverId)?.name || "Transporter"} · {row.vehicleNumber}</p>}
            {row.price != null && <p>Accepted freight {rupees(row.price)}</p>}
          </>}
        </>}
        <small>Updated {date(row.updatedAt)}</small>
      </article>)}</div> : <EmptyState title={`No ${kind} yet`} description="Records will appear here as marketplace activity begins." />}
    {data.pages > 1 && <div className="page-action">
      <button className="btn btn-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page} of {data.pages}</span>
      <button className="btn btn-secondary" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
    </div>}
  </>}</Resource>;
}

function Activity({ activity }) {
  return activity.length ? <ul className="item-list">{activity.map(item => <li key={item._id}>
    <span><strong>{item.commodity} · {Number(item.kg).toLocaleString("en-IN")} kg</strong>
      <small>{date(item.updatedAt)}</small></span><StatusBadge status={item.status} />
  </li>)}</ul> : <EmptyState compact title="No recent orders" description="Recent order changes appear here." />;
}
