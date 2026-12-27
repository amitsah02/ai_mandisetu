import { io } from "socket.io-client";
import { lazy, Suspense } from "react";
import Assistant from "./Assistant";
import Prices from "./Prices";
import Notifications from "./Notifications";
import Shipments from "./Shipments";
import Planner from "./Planner";
import Offers from "./Offers";
import Orders from "./Orders";
import Requirements from "./Requirements";
import Catalog from "./Catalog";
import Inventory from "./Inventory";
import { Applications } from "./Accounts";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ShieldCheck, ShoppingBag, Store, Truck } from "lucide-react";
import { api, explain, origin, socketOptions } from "../services/api";
import { loginWithGoogle } from "../services/googleAuth";
import { NewPassword } from "./GoogleLogin";
import AppLayout, { LoadingState, PageHeader, StatusBadge } from "./AppLayout";
import BuyerOverview from "./BuyerOverview";
import Suppliers from "./Suppliers";
import SellerDashboard from "./SellerDashboard";
import AddProduct from "./AddProduct";
import TransporterDashboard from "./TransporterDashboard";

const Reports = lazy(() => import("./Reports"));
const AdminWorkspace = lazy(() => import("./AdminWorkspace"));
const statuses = {
  approved: "Approved", pending: "Under review", rejected: "Not approved",
  suspended: "Suspended", not_applied: "Not applied"
};

export default function Dashboard({ session, welcome = false, onUpdate, onSignOut }) {
  const [draft, setDraft] = useState(null);
  const [planInput, setPlanInput] = useState(null);
  const [assistantPlan, setAssistantPlan] = useState(null);
  const [marketCommodity, setMarketCommodity] = useState("");
  const [updates, setUpdates] = useState(0);
  const [page, setPage] = useState("Overview");
  const [profile, setProfile] = useState(null);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(welcome ? "Signed in successfully." : "");
  const landed = useRef(false);
  const [assistantConversation, setAssistantConversation] = useState([]);
  const { user, token } = session;

  useEffect(() => {
    let ignore = false;
    api("profiles/me", undefined, token).then(data => {
      if (ignore) return;
      const { admin, selling, transport } = data.capabilities;
      const area = admin.enabled ? "admin" : selling.status === "approved" ? "seller"
        : transport.status === "approved" ? "transporter" : "buyer";
      window.history.replaceState(null, "", "/dashboard/" + area);
      // Start in the account's workspace on first load.
      if (!landed.current && area === "admin") setPage("Admin");
      if (!landed.current && area === "seller") setPage("Seller Dashboard");
      if (!landed.current && area === "transporter") setPage("Transporter Dashboard");
      landed.current = true;
      setProfile(data);
      // Refresh protected pages only after applying any change in permissions.
      if (retry) setUpdates(n => n + 1);
    }).catch(err => {
      if (ignore) return;
      if (err.status === 401 || err.status === 403) onSignOut("Please sign in again.");
      else setFailed(true);
    });
    return () => { ignore = true; };
  }, [token, retry, onSignOut]);

  useEffect(() => {
    if (!session.browser) return;
    const socket = io(origin, socketOptions);
    socket.on("notification", () => {
      setNotice("Account activity updated. Open Notifications for details.");
      setRetry(n => n + 1);
    });
    return () => socket.disconnect();
  }, [session]);

  async function savePassword(event) {
    event.preventDefault();
    const { password, confirm } = Object.fromEntries(new FormData(event.currentTarget));
    if (password !== confirm) return setError("The passwords don’t match.");
    setBusy(true);
    setError("");
    try {
      const { firebaseToken } = await loginWithGoogle();
      const action = profile.methods.password ? "replace" : "set";
      const next = await api("auth/password/google", { firebaseToken, password, action }, token);
      setProfile(null);
      setEditing(false);
      setNotice("Password saved. You can now sign in with Google or your password.");
      onUpdate(next);
    } catch (err) {
      if (err.status === 401 && !err.code) return onSignOut("Please sign in again.");
      setError(err.code === "GOOGLE_CONFLICT" ? "Choose the Google account connected to this profile." : explain(err));
    } finally {
      setBusy(false);
    }
  }

  const caps = profile?.capabilities;
  // Open jobs can change before any driver is assigned to receive notifications.
  useEffect(() => {
    if (caps?.transport.status !== "approved" || !["Transporter Dashboard", "Deliveries"].includes(page)) return;
    const refreshJobs = () => { if (!document.hidden) setUpdates(n => n + 1); };
    const timer = setInterval(refreshJobs, 30000);
    window.addEventListener("focus", refreshJobs);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refreshJobs);
    };
  }, [caps?.transport.status, page]);

  const methods = profile?.methods;
  const roles = caps && [
    [ShoppingBag, "Buyer", caps.buying.enabled ? "Active" : "Unavailable"],
    [Store, "Seller", statuses[caps.selling.status]],
    [Truck, "Transporter", statuses[caps.transport.status]],
    ...(caps.admin.enabled ? [[ShieldCheck, "Administrator", "Active"]] : [])
  ];

  // Short description and content for each workspace section.
  const sections = {
    "Overview": {},
    "Marketplace": { about: "Browse listed lots, compare asking prices and place wholesale orders.",
      view: <Catalog key={marketCommodity || "marketplace"} initialCommodity={marketCommodity} user={user} onPostRequirement={() => setPage("Purchase Requirements")}
        onPlan={input => { setPlanInput(input); setAssistantPlan(null); changePage("Smart Procurement"); }} /> },
    "Smart Procurement": { about: "Plan a purchase across several suppliers by estimated landed cost.", view: <Planner initial={planInput} initialResult={assistantPlan} /> },
    "Purchase Requirements": { about: "Publish what you need and compare quotations from approved sellers.", view: <Requirements initial={draft} /> },
    "My Orders": { about: "Track confirmations, request freight and confirm receipt.", view: <Orders updates={updates} go={changePage} /> },
    "Suppliers": { about: "Sellers with active stock on MandiSetu.", view: <Suppliers onBrowse={() => setPage("Marketplace")} /> },
    "Logistics": { about: "Freight quotes and shipment tracking for your orders.", view: <Shipments user={user} updates={updates} /> },
    "Market Prices": { about: "Government mandi price records where available.", view: <Prices /> },
    "AI Assistant": { about: "Describe a wholesale requirement in Hindi, English or Hinglish and compare real supplier lots.",
      view: <Assistant initialMessages={assistantConversation} onMessages={setAssistantConversation} draftRequest={data => { setDraft(data); changePage("Purchase Requirements"); }}
        openPlanner={(data, planning) => { setPlanInput(data); setAssistantPlan(planning); changePage("Smart Procurement"); }}
        openSuppliers={commodity => { setMarketCommodity(commodity || ""); changePage("Marketplace"); }}
        openCheckout={(data, planning) => { setPlanInput(data); setAssistantPlan(planning); changePage("Smart Procurement"); }} /> },
    "Notifications": { about: "Updates on your orders, quotations and applications.", view: <Notifications key={updates} /> },
    "Profile": {},
    "Applications": { about: "Apply to sell produce or offer transport from the same account.",
      view: <Applications profile={profile} refresh={() => setRetry(n => n + 1)} /> },
    "Reports": { about: "Your purchase and sales activity.", view: <Reports /> }
  };
  // Seller pages render their own header (custom). Publishing needs backend approval.
  if (caps) sections["Seller Dashboard"] = {
    custom: caps.selling.status === "not_applied" ? <>
      <PageHeader eyebrow="SELLER DASHBOARD" title="Become a seller" description="Apply to list wholesale produce on MandiSetu." />
      <Applications profile={profile} only="seller" refresh={() => setRetry(n => n + 1)} />
    </> : <SellerDashboard status={caps.selling.status} seller={profile.seller} go={changePage} updates={updates} />
  };
  if (caps?.selling.status === "approved") {
    sections["Add Product"] = { custom: <AddProduct seller={profile.seller} onDone={changePage} /> };
    sections.Inventory = { custom: <Inventory onAdd={() => changePage("Add Product")} updates={updates} /> };
    sections.Sales = { about: "Orders from buyers for your lots.", view: <Orders sales updates={updates} /> };
    sections.Bids = { about: "Open buyer requirements you can quote on.", view: <Offers /> };
  }
  if (caps) sections["Transporter Dashboard"] = { custom: <TransporterDashboard profile={profile} go={changePage}
    refresh={() => setRetry(n => n + 1)} updates={updates} /> };
  if (caps?.transport.status === "approved") sections.Deliveries = { custom: <Shipments driver vehicle={profile.transporter}
    updates={updates} go={changePage} /> };
  if (caps?.admin.enabled) for (const name of ["Admin", "Admin Applications", "Admin Users", "Admin Products", "Admin Orders", "Admin Shipments"]) {
    sections[name] = { custom: <AdminWorkspace page={name} adminId={user.id} go={changePage} updates={updates} onSignOut={onSignOut} /> };
  }

  function changePage(next, dismiss) {
    setNotice("");
    if (dismiss) return;
    setPage(next);
    window.scrollTo?.(0, 0);
  }

  if (failed || !profile) return <div className="workspace-boot">
    {failed ? <div className="boot-card"><h1>We couldn’t load your account</h1>
      <p>Check your connection and try again.</p>
      <button className="btn btn-primary" onClick={() => { setFailed(false); setRetry(retry + 1); }}>Try again</button>
      <button className="btn btn-ghost" onClick={() => onSignOut()}>Sign out</button>
    </div> : <LoadingState />}
  </div>;

  // A page can disappear when capabilities change (e.g. seller suspended).
  const current = sections[page] ? page : "Overview";
  const { about: description, view: content, custom } = sections[current];

  return <AppLayout name={user.name} page={current} sections={sections} onChange={changePage}
    onSignOut={onSignOut} notice={notice}>
    {current === "Overview" && <BuyerOverview name={user.name} buyerId={user.id} roles={roles} go={changePage} updates={updates} />}
    {custom && <Suspense fallback={<LoadingState />}>{custom}</Suspense>}
    {content && <>
      <PageHeader eyebrow="WORKSPACE" title={current} description={description} />
      <div className="feature-surface"><Suspense fallback={<LoadingState />}>{content}</Suspense></div>
    </>}
    {current === "Profile" && <>
      <PageHeader eyebrow="ACCOUNT" title="Profile" description="Your account details, capabilities and sign-in methods." />
      <div className="profile-grid">
        <section className="panel-card">
          <div className="profile-id"><span className="profile-avatar">{user.name?.charAt(0)?.toUpperCase()}</span>
            <div><h2>{user.name}</h2><p className="muted">{user.email}</p></div></div>
          <h3 className="section-label">Account access</h3>
          <ul className="access-list">{roles.map(([Icon, label, status]) =>
            <li key={label}><Icon size={18} /><span>{label}</span><StatusBadge status={status} /></li>)}</ul>
          <button className="btn btn-secondary" onClick={() => changePage("Applications")}>Seller and transporter applications</button>
        </section>
        <section className="panel-card">
          <h2>Sign-in methods</h2>
          <ul className="access-list">
            {methods.google && <li><CheckCircle2 size={18} /><span>Google connected</span></li>}
            {methods.password && <li><CheckCircle2 size={18} /><span>Password enabled</span></li>}
          </ul>
          {!methods.google && <p className="muted">To connect Google, sign out and choose the same email with Google. Confirm your password once.</p>}
          {methods.google && !editing && <button className="btn btn-secondary" onClick={() => setEditing(true)}>
            {methods.password ? "Change password" : "Set password"}
          </button>}
          {editing && <form className="stacked-form" onSubmit={savePassword}>
            <p className="muted">Confirm this change with your connected Google account. Other sessions will end.</p>
            {error && <p role="alert" className="error">{error}</p>}
            <fieldset disabled={busy}>
              <NewPassword />
              <button className="btn btn-primary" type="submit">{busy ? "Verifying…" : "Verify with Google and save"}</button>
              <button type="button" className="btn btn-ghost" onClick={() => { setEditing(false); setError(""); }}>Cancel</button>
            </fieldset>
          </form>}
        </section>
      </div>
    </>}
  </AppLayout>;
}
