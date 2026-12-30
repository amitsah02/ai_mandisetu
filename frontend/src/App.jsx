import Prices from "./components/Prices";
import Catalog from "./components/Catalog";
import { api } from "./services/api";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Check, Menu, Store, X } from "lucide-react";
import GoogleLogin from "./components/GoogleLogin";
import HomePage from "./components/HomePage";
import { LoadingState, PageHeader } from "./components/AppLayout";
import { commodityPhotos } from "./services/commodityImages";

const Dashboard = lazy(() => import("./components/Dashboard"));
const pages = {
  "/": "Home",
  "/how": "How it works",
  "/suppliers": "Find suppliers",
  "/prices": "Market prices",
  "/login": "Sign in",
  "/credits": "Photo credits"
};

export default function App({ resetToken = null, startPath = "/login" }) {
  const [page, setPage] = useState(pages[startPath] || "Sign in");
  const [session, saveSession] = useState(null);
  const [notice, setNotice] = useState("");
  const [recoveryToken, setRecoveryToken] = useState(resetToken);
  const [menuOpen, setMenuOpen] = useState(false);
  // True only right after the user signs in on this page, not when a session is restored.
  const [justSignedIn, setJustSignedIn] = useState(false);

  const [restoring, setRestoring] = useState(() => {
    try {
      return !resetToken && sessionStorage.getItem("signedIn") === "yes";
    } catch {
      return false;
    }
  });

  function navigate(path) {
    history.pushState(null, "", path);
    setPage(pages[path.split("?")[0]]);
    window.scrollTo?.(0, 0);
  }

  useEffect(() => {
    const onBack = () => setPage(pages[location.pathname] || "Sign in");
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

  function setSession(value) {
    try {
      if (value?.browser) sessionStorage.setItem("signedIn", "yes");
      if (!value) sessionStorage.removeItem("signedIn");
    } catch {
      // This flag only tells the next page load to check the session cookie.
    }
    saveSession(value);
  }

  function signIn(value) {
    setJustSignedIn(true);
    setSession(value);
  }

  useEffect(() => {
    if (!restoring) return;
    let active = true;
    api("auth/session").then(data => {
      if (active) setSession(data);
    }).catch(() => {
      if (active) setSession(null);
    }).finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, [restoring]);

  const signOut = useCallback(async (message = "Signed out successfully.") => {
    if (session?.browser) {
      try { await api("auth/logout", {}); }
      catch { message = "Signed out locally. Clear site cookies before leaving a shared device."; }
    }
    setPage("Sign in");
    setJustSignedIn(false);
    setSession(null);
    setNotice(message);
    window.history.replaceState(null, "", "/login");
  }, [session]);

  useEffect(() => {
    if (!session?.expiresAt) return;
    const check = () => {
      if (Date.now() >= session.expiresAt) signOut("Your session expired. Please sign in again.");
    };
    const timer = setInterval(check, 15000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [session, signOut]);

  // Signed-out visitors on a protected URL (e.g. /dashboard/buyer) see sign-in at /login.
  useEffect(() => {
    if (!restoring && !session && !pages[location.pathname]) history.replaceState(null, "", "/login");
  }, [restoring, session]);

  if (restoring) return <div className="workspace-boot"><p className="loading-state" role="status">Restoring your account…</p></div>;
  if (session) return <Suspense fallback={<LoadingState />}>
    <Dashboard session={session} welcome={justSignedIn} onUpdate={setSession} onSignOut={signOut} />
  </Suspense>;

  const link = (path, label, className) => <a key={path + label} href={path} className={className}
    aria-current={page === pages[path] && !className ? "page" : undefined}
    onClick={event => { event.preventDefault(); setMenuOpen(false); navigate(path); }}>{label}</a>;

  return (
    <div className="public-shell">
      <header className="site-header">
        <div className="site-header-inner">
          <a className="brand" href="/" onClick={event => { event.preventDefault(); navigate("/"); }}>
            <span className="brand-mark"><Store size={19} /></span>MandiSetu <b>AI</b>
          </a>
          {!recoveryToken && <>
            <nav className={`site-nav ${menuOpen ? "is-open" : ""}`} aria-label="Main">
              {link("/suppliers", "Find suppliers")}
              {link("/prices", "Market prices")}
              {link("/how", "How it works")}
            </nav>
            <div className="site-actions">
              {link("/login", "Sign in", "btn btn-ghost")}
              {link("/login", "Start sourcing", "btn btn-primary")}
              <button className="icon-button site-menu" aria-label="Menu" aria-expanded={menuOpen}
                onClick={() => setMenuOpen(open => !open)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
            </div>
          </>}
        </div>
      </header>
      {page === "Home" ? <HomePage onNavigate={navigate} /> : <main className={`public-main ${page === "Sign in" ? "narrow" : ""}`}>
        {page === "Market prices" && <PublicPage eyebrow="MARKET DATA" title="Mandi prices"
          text="Daily modal, minimum and maximum prices from government mandi records, where available."><Prices /></PublicPage>}
        {page === "How it works" && <HowItWorks onNavigate={navigate} />}
        {page === "Photo credits" && <PhotoCredits />}
        {page === "Find suppliers" && <PublicPage eyebrow="MARKETPLACE" title="Listed lots and suppliers"
          text="Search active wholesale lots by commodity and mandi. Sign in to place orders or request quotations."><Catalog onSignIn={() => navigate("/login")} /></PublicPage>}
        {page === "Sign in" && <div className="auth-layout">
          <div className="auth-aside">
            <span className="eyebrow">ONE ACCOUNT FOR TRADE</span>
            <h2>Buy, sell and move produce from a single MandiSetu account.</h2>
            <p>Every account starts with buying access. Apply to sell or transport from your profile — no need to pick a role now.</p>
            <ul>
              <li><Check size={17} />Compare listed lots with freight shown separately</li>
              <li><Check size={17} />Publish requirements and collect seller quotations</li>
              <li><Check size={17} />Request transport once a seller confirms stock</li>
            </ul>
          </div>
          <GoogleLogin onAuthenticated={signIn} recoveryToken={recoveryToken} clearRecovery={() => setRecoveryToken(null)} notice={notice} />
        </div>}
      </main>}
    </div>
  );
}

function PhotoCredits() {
  return <PublicPage eyebrow="ATTRIBUTION" title="Photo credits"
    text="Commodity photos come from Wikimedia Commons. They were resized and cropped to 960 × 640 WebP and are shared under the same licenses.">
    <ul className="credit-list">{Object.values(commodityPhotos).map(({ src, srcSet, label, credit: [title, author, license, licenseUrl, source] }) =>
      <li key={label} className="page-card">
        <img src={src} srcSet={srcSet} sizes="96px" alt="" width="960" height="640" loading="lazy" decoding="async" />
        <div><strong>{label}</strong>
          <p>“<a href={source} target="_blank" rel="noreferrer">{title}</a>” by {author}</p>
          <p><a href={licenseUrl} target="_blank" rel="noreferrer">{license}</a> · via Wikimedia Commons</p>
        </div>
      </li>)}
    </ul>
  </PublicPage>;
}

function PublicPage({ eyebrow, title, text, children }) {
  return <>
    <PageHeader eyebrow={eyebrow} title={title} description={text} />
    <div className="feature-content">{children}</div>
  </>;
}

const steps = [
  ["Find stock or post a requirement", "Search listed lots by commodity and mandi, or publish one requirement with quantity, grade, delivery city and bid deadline."],
  ["Compare landed cost", "Goods and freight are shown separately. The procurement planner can split a quantity across several sellers."],
  ["Confirm the order", "At checkout, stock is held for 24 hours while each seller confirms availability."],
  ["Arrange transport", "Once stock is confirmed, request freight quotes from approved transporters and track the shipment."]
];

function HowItWorks({ onNavigate }) {
  return <>
    <PageHeader eyebrow="HOW IT WORKS" title="From requirement to delivery"
      description="Buy by the kilogram, quintal or tonne. The same account can later be approved to sell or transport." />
    <ol className="how-list">{steps.map(([title, text], index) => <li key={title} className="page-card">
      <span className="how-number">{index + 1}</span><div><h2>{title}</h2><p>{text}</p></div>
    </li>)}</ol>
    <div className="page-card how-cta">
      <div><h2>Selling or transporting?</h2><p className="muted">Sign in, then apply from your profile. Applications are reviewed before access is enabled.</p></div>
      <button className="btn btn-primary" onClick={() => onNavigate("/login")}>Sign in to apply</button>
    </div>
  </>;
}
