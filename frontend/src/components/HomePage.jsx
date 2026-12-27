import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  ClipboardList,
  MapPin,
  PackageCheck,
  Route,
  Search,
  Sprout,
  Truck,
} from "lucide-react";
import "./HomePage.css";
import MandiIllustration from "./MandiIllustration";
import { commodityPhotos } from "../services/commodityImages";

const commodities = [
  ["potato", "Aloo", "Mesh sacks, traded by quintal", "potato"],
  ["onion", "Pyaz", "Graded by bulb size", "onion"],
  ["tomato", "Tamatar", "Crates, by kg or quintal", "tomato"],
  ["wheat", "Gehu", "Bulk grain, by the tonne", "wheat"],
  ["rice", "Chawal", "Paddy and milled rice", "rice"],
  ["maize", "Makka", "Cobs and shelled grain", "maize"],
  ["pulses", "Dal", "Chana, tur, moong, masoor", "dal"],
  ["vegetables", "Sabzi", "Cauliflower, cabbage and more", ""]
].map(([key, local, note, search]) => ({ ...commodityPhotos[key], key, local, note, search }));

const steps = [
  { number: "01", icon: Search, title: "Find stock or post a requirement", description: "Search listed lots by commodity and mandi, or publish quantity, grade and delivery city for sellers to quote on." },
  { number: "02", icon: ClipboardList, title: "Compare landed cost", description: "Goods and freight are shown separately. The planner can split a large quantity across several sellers." },
  { number: "03", icon: Truck, title: "Confirm and dispatch", description: "Stock is held for 24 hours while sellers confirm. Then request freight quotes from approved transporters." },
];

const roles = [
  { label: "FOR BUYERS", title: "Procure in bulk", description: "Compare lots across mandis, collect quotations against one requirement and track every order to delivery.", icon: Search, action: "Browse listed lots", path: "/suppliers" },
  { label: "FOR SELLERS", title: "Sell to wholesale buyers", description: "List graded stock with minimum order quantities and quote on open buyer requirements after approval.", icon: PackageCheck, action: "Apply to sell", path: "/login" },
  { label: "FOR TRANSPORTERS", title: "Carry confirmed loads", description: "Register your vehicle and service area, quote on matching loads and update delivery progress.", icon: Route, action: "Apply to transport", path: "/login" },
];

export default function HomePage({ onNavigate }) {
  const go = (path) => onNavigate?.(path);

  return (
    <div className="home-page">
      <section className="home-hero" aria-labelledby="home-heading">
        <div className="home-hero-copy">
          <span className="home-eyebrow"><span className="home-eyebrow-mark" /> B2B AGRICULTURAL WHOLESALE</span>
          <h1 id="home-heading">Source produce in bulk, <em>direct from mandi sellers.</em></h1>
          <p>Compare listed lots by grade and price, collect quotations from several sellers and arrange freight for quintal- and tonne-scale orders.</p>
          <div className="home-actions">
            <button type="button" className="home-button home-button-primary" onClick={() => go("/suppliers")}>Browse commodities <ArrowUpRight size={18} aria-hidden="true" /></button>
            <button type="button" className="home-button home-button-quiet" onClick={() => go("/how")}>See how it works <ArrowRight size={18} aria-hidden="true" /></button>
          </div>
          <div className="home-hero-note"><span className="home-note-rule" /> For traders, processors, retailers and institutional buyers.</div>
        </div>
        <div className="home-hero-art">
          <MandiIllustration />
          <div className="home-lot-card">
            <strong>EVERY LISTING SHOWS</strong>
            <ul>
              <li><Check size={15} /> Commodity, variety and grade</li>
              <li><Check size={15} /> Available stock and minimum order</li>
              <li><Check size={15} /> Asking price per kg, quintal or tonne</li>
              <li><Check size={15} /> Estimated freight and delivery days</li>
            </ul>
          </div>
          <div className="home-art-caption"><span>MANDI LOT</span><ArrowDownRight size={21} /><span>YOUR WAREHOUSE</span></div>
          <div className="home-art-tag"><Sprout size={17} /> Sold by kg, quintal or tonne</div>
        </div>
      </section>

      <div className="home-section-index" aria-hidden="true"><span>01 / DISCOVER</span><span>BETTER SOURCING BEGINS HERE</span></div>

      <section className="home-section home-discover" aria-labelledby="home-discover-title">
        <div className="home-section-heading">
          <div><span className="home-kicker">COMMODITIES</span><h2 id="home-discover-title">Browse by commodity</h2><p>Each listing shows mandi, grade, available quantity, minimum order and estimated freight.</p></div>
          <button type="button" className="home-inline-link" onClick={() => go("/suppliers")}>Browse all listings <ArrowUpRight size={18} aria-hidden="true" /></button>
        </div>
        <div className="home-commodity-grid">
          {commodities.map(item => (
            <button type="button" className="home-commodity" key={item.key}
              onClick={() => go(item.search ? "/suppliers?commodity=" + item.search : "/suppliers")}
              aria-label={`Browse ${item.label.toLowerCase()} listings`}>
              <img src={item.src} srcSet={item.srcSet} sizes="(max-width: 700px) 50vw, 300px" alt={item.alt} width="960" height="640" loading="lazy" decoding="async" />
              <span className="home-commodity-body">
                <span className="home-commodity-name"><strong>{item.label}</strong><em>{item.local}</em></span>
                <span className="home-commodity-note">{item.note}</span>
              </span>
              <ArrowUpRight className="home-commodity-arrow" size={18} aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      <section className="home-process" aria-labelledby="home-process-title">
        <div className="home-process-intro"><span className="home-kicker">HOW MANDISETU WORKS</span><h2 id="home-process-title">From requirement to delivery</h2><p>One flow for sourcing, order confirmation and transport.</p><button type="button" className="home-inline-link" onClick={() => go("/how")}>How it works <ArrowUpRight size={18} aria-hidden="true" /></button></div>
        <div className="home-step-list">{steps.map(({ number, icon: Icon, title, description }) => <div className="home-step" key={number}><span className="home-step-number">{number}</span><span className="home-step-icon"><Icon size={23} strokeWidth={1.7} aria-hidden="true" /></span><div><h3>{title}</h3><p>{description}</p></div><ChevronRight size={19} className="home-step-chevron" aria-hidden="true" /></div>)}</div>
      </section>

      <section className="home-section home-roles" aria-labelledby="home-roles-title"><div className="home-section-heading"><div><span className="home-kicker">ONE ACCOUNT, THREE CAPABILITIES</span><h2 id="home-roles-title">Buy, sell or transport</h2><p>Every account can buy. Selling and transport are enabled after an application is reviewed.</p></div></div><div className="home-role-grid">{roles.map(({ label, title, description, icon: Icon, action, path }) => <article className="home-role" key={label}><span className="home-role-icon"><Icon size={25} strokeWidth={1.6} aria-hidden="true" /></span><span className="home-kicker">{label}</span><h3>{title}</h3><p>{description}</p><button type="button" className="home-inline-link" onClick={() => go(path)}>{action} <ArrowUpRight size={18} aria-hidden="true" /></button></article>)}</div></section>

      <section className="home-procurement" aria-labelledby="home-procurement-title"><div className="home-procurement-copy"><span className="home-kicker">SMART PROCUREMENT</span><h2 id="home-procurement-title">Plan a purchase across several sellers</h2><p>Enter commodity, quantity, delivery city and maximum delivery days. The planner compares listed lots and ranks combinations by estimated landed cost — goods plus freight.</p><button type="button" className="home-button home-button-light" onClick={() => go("/login")}>Start sourcing <ArrowUpRight size={18} aria-hidden="true" /></button></div><div className="home-procurement-card" aria-label="Procurement workflow"><div className="home-procurement-card-head"><span>PROCUREMENT PLAN</span><span className="home-card-dots" aria-hidden="true">● ● ●</span></div><div className="home-procurement-line"><Search size={20} /><span>Match listed lots to quantity and grade</span><Check size={17} /></div><div className="home-procurement-line"><ClipboardList size={20} /><span>Compare goods + freight per plan</span><Check size={17} /></div><div className="home-procurement-line"><Truck size={20} /><span>Review checkout and request transport</span><ArrowRight size={17} /></div><div className="home-procurement-card-foot">ESTIMATES FROM SELLER LISTINGS</div></div></section>

      <section className="home-section home-logistics" aria-labelledby="home-logistics-title"><div className="home-logistics-visual" aria-hidden="true"><div className="home-logistics-path" /><span className="home-logistics-point home-logistics-origin"><Sprout size={23} /></span><span className="home-logistics-point home-logistics-destination"><MapPin size={23} /></span><span className="home-logistics-label home-logistics-label-origin">MANDI</span><span className="home-logistics-label home-logistics-label-destination">DESTINATION</span><span className="home-logistics-truck"><Truck size={27} /></span></div><div className="home-logistics-copy"><span className="home-kicker">SOURCING AND LOGISTICS</span><h2 id="home-logistics-title">Freight is part of the price</h2><p>Each lot shows estimated freight and delivery days to your city. After a seller confirms stock, approved transporters quote on the load and you track pickup, transit and delivery.</p><button type="button" className="home-inline-link" onClick={() => go("/how")}>See the full process <ArrowUpRight size={18} aria-hidden="true" /></button></div></section>

      <footer className="home-footer"><div className="home-footer-top"><div><span className="home-footer-brand"><Sprout size={24} aria-hidden="true" /> MandiSetu <span>AI</span></span><p>Wholesale agricultural marketplace for buyers, sellers and transporters across Indian mandis.</p></div><div className="home-footer-links"><div><strong>EXPLORE</strong><button type="button" onClick={() => go("/suppliers")}>Find suppliers</button><button type="button" onClick={() => go("/prices")}>Market prices</button><button type="button" onClick={() => go("/how")}>How it works</button><button type="button" onClick={() => go("/credits")}>Photo credits</button></div><div><strong>GET STARTED</strong><button type="button" onClick={() => go("/login")}>Sign in</button><button type="button" onClick={() => go("/login")}>Create an account</button></div></div></div><div className="home-footer-bottom"><span>© 2026 MandiSetu AI. All rights reserved.</span><span>Prices and freight shown are seller estimates until confirmed.</span></div></footer>
    </div>
  );
}
