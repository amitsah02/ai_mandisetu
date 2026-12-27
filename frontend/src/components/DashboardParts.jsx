export function StatCard({ icon: Icon, label: title, value, note }) {
  return <div className="stat-card"><span className="stat-icon"><Icon size={19} /></span>
    <span className="stat-label">{title}</span><strong>{value}</strong><small>{note}</small></div>;
}

export function Panel({ title, action, className = "", children }) {
  return <section className={`panel-card ${className}`}><div className="panel-card-head"><h2>{title}</h2>{action}</div>{children}</section>;
}

// Shared loading / error / content switch for each panel.
export function PanelBody({ state, what, children }) {
  if (state.loading) return <p className="muted panel-status" role="status">Loading {what}…</p>;
  if (state.failed) return <p className="muted panel-status">Couldn’t load {what}.
    <button type="button" className="link-button" onClick={state.retry}>Retry</button></p>;
  return children;
}
