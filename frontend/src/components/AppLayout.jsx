import { useEffect, useRef, useState } from "react";
import { ArrowRight, Bell, Boxes, ChartNoAxesCombined, ClipboardList, Gauge, LayoutDashboard, LogOut, Menu, Package, PackagePlus, Search, Settings2, Shield, ShoppingBag, Sparkles, Store, Truck, UserRound, Users, Wallet, X } from "lucide-react";

const groups = [
  { title: "WORKSPACE", items: [
    ["Overview", LayoutDashboard], ["Marketplace", Search], ["Smart Procurement", Sparkles],
    ["Purchase Requirements", ClipboardList], ["My Orders", Package], ["Suppliers", Store]
  ] },
  { title: "SELLING", items: [
    ["Seller Dashboard", Gauge], ["Add Product", PackagePlus], ["Inventory", Boxes], ["Sales", Wallet], ["Bids", ClipboardList]
  ] },
  { title: "TRANSPORT", items: [["Transporter Dashboard", Truck], ["Deliveries", Package]] },
  { title: "ADMINISTRATION", items: [["Admin", Shield], ["Admin Applications", ClipboardList],
    ["Admin Users", Users], ["Admin Products", Boxes], ["Admin Orders", ShoppingBag], ["Admin Shipments", Truck]] },
  { title: "TOOLS & ACCOUNT", items: [
    ["Logistics", Truck], ["Market Prices", ChartNoAxesCombined], ["AI Assistant", Sparkles],
    ["Notifications", Bell], ["Profile", UserRound]
  ] }
];
const extra = [["Applications", Settings2], ["Reports", ChartNoAxesCombined]];

export function PageHeader({ eyebrow, title, description, action }) {
  return <div className="page-heading">
    <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {action && <div className="page-action">{action}</div>}
  </div>;
}

export function StatusBadge({ status }) {
  return <span className={`status-badge status-${String(status).toLowerCase().replace(/\W+/g, "-")}`}>{status}</span>;
}

// compact: a short horizontal layout for empty panels on the overview.
export function EmptyState({ icon: Icon = ClipboardList, title, description, action, compact = false }) {
  return <div className={`empty-state ${compact ? "is-compact" : ""}`}><span className="empty-icon"><Icon size={compact ? 18 : 22} /></span>
    <div className="empty-copy"><h3>{title}</h3><p>{description}</p>{action && <div className="empty-action">{action}</div>}</div>
  </div>;
}

export function LoadingState() { return <div className="loading-state" role="status">Loading your workspace…</div>; }

export default function AppLayout({ name, page, sections, onChange, onSignOut, notice, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const openButton = useRef(null);
  const closeButton = useRef(null);
  useEffect(() => {
    if (menuOpen) closeButton.current?.focus();
  }, [menuOpen]);
  function closeMenu() {
    if (menuOpen) openButton.current?.focus();
    setMenuOpen(false);
  }
  const available = new Set(Object.keys(sections));
  const select = item => { onChange(item); closeMenu(); };
  function link([label, Icon]) {
    return available.has(label) && <button className="side-link" key={label} type="button" aria-current={page === label ? "page" : undefined} onClick={() => select(label)}>
      <Icon size={18} strokeWidth={1.8} /><span>{label}</span>{page === label && <span className="side-current" aria-hidden="true" />}
    </button>;
  }
  return <div className="workspace" onKeyDown={event => { if (menuOpen && event.key === "Escape") closeMenu(); }}>
    {menuOpen && <button className="workspace-scrim" aria-label="Close navigation" tabIndex={-1} onClick={closeMenu} />}
    <aside className={`workspace-sidebar ${menuOpen ? "is-open" : ""}`} aria-label="Workspace navigation">
      <div className="sidebar-brand"><span className="brand-mark"><Store size={22} /></span><span>MandiSetu <b>AI</b><small>TRADE WORKSPACE</small></span>
        <button ref={closeButton} className="mobile-close icon-button" aria-label="Close navigation" onClick={closeMenu}><X size={20} /></button>
      </div>
      <div className="sidebar-scroll">{[...groups, { title: "OTHER CAPABILITIES", items: extra }].map(group =>
        group.items.some(([label]) => available.has(label)) && <div className="side-group" key={group.title}>
          <span className="side-label">{group.title}</span>{group.items.map(link)}</div>)}
      </div>
      <div className="sidebar-bottom"><span className="sidebar-avatar" aria-hidden="true">{name?.charAt(0)?.toUpperCase() || "M"}</span><span className="sidebar-user"><strong>{name}</strong><small>My account</small></span><button className="icon-button" title="Sign out" aria-label="Sign out" onClick={() => onSignOut()}><LogOut size={18} /></button></div>
    </aside>
    <div className="workspace-main">
      <div className="workspace-topbar"><button ref={openButton} className="icon-button menu-toggle" aria-label="Open navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu size={22} /></button>
        <span className="topbar-path">Workspace <ArrowRight size={13} /> <strong>{page}</strong></span>
        <div className="topbar-actions"><button className="icon-button" title="Notifications" aria-label="Notifications" onClick={() => select("Notifications")}><Bell size={19} /></button>
          <button className="account-trigger" onClick={() => select("Profile")} aria-label="Open profile"><span className="topbar-avatar">{name?.charAt(0)?.toUpperCase() || "M"}</span><span>{name}</span></button></div>
      </div>
      <div className="workspace-content">{notice && <div className="workspace-notice" role="status">{notice}<button aria-label="Dismiss notice" onClick={() => onChange(page, true)}><X size={15} /></button></div>}{children}</div>
    </div>
  </div>;
}
