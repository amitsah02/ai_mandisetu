import { useState } from "react";
import { MapPin, SearchX } from "lucide-react";
import { EmptyState } from "./AppLayout";
import { Form, Resource } from "./MarketUI";
import { rupees } from "../services/units";
import { useMarketDay } from "../services/useMarketDay";

const fields = {
  commodity: ["Commodity", "search", true], state: ["State", "text", true],
  district: ["District", "text", true], mandi: ["Mandi", "search", true],
  date: ["Report date", "date", true]
};
const kgPrice = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 4 });

function PriceCard({ item, today, historical }) {
  const unit = item.perKg && item.unit;
  return <article className="listing-card">
    <div className="listing-top">
      <div className="market-crop"><h3>{item.commodity}</h3>
        <span className="listing-sub">{[item.variety, item.grade].filter(Boolean).join(" · ")}</span>
      </div>
      <div className="listing-price"><strong>{rupees(item.modal)}</strong>
        <span>{unit ? "Modal per " + unit : "Modal · Unit unspecified"}</span>
      </div>
    </div>
    <p className="listing-seller"><MapPin size={14} /> {item.market} · {item.district}, {item.state}</p>
    <dl className="listing-facts">
      <div><dt>Minimum{unit && " / " + unit}</dt><dd>{rupees(item.min)}</dd></div>
      <div><dt>Maximum{unit && " / " + unit}</dt><dd>{rupees(item.max)}</dd></div>
      {unit && <div><dt>Modal / kg</dt><dd>{kgPrice.format(item.perKg.modal)}</dd></div>}
      <div><dt>Reported</dt><dd><time dateTime={item.date}>{item.date}</time></dd></div>
    </dl>
    <div>{item.stale || item.date !== today
      ? <span className="status-badge status-pending">{historical ? "Earlier report" : "No newer report on file"}</span>
      : <span className="status-badge status-active">Reported today</span>}</div>
    <p className="listing-updated">Source · {item.source}
      {unit && item.unitBasis === "convention" && <><br />Unit based on wholesale reporting conventions</>}</p>
  </article>;
}

function Reports({ data, date }) {
  const today = useMarketDay(data.today);
  if (!data.available && !data.records.length) return <p role="status">Government data is unavailable. No verified prices are available for this search.</p>;
  if (!data.records.length) return <EmptyState icon={SearchX} title="No reported prices for this search"
    description="Try another mandi, a broader commodity name or a different report date." />;
  return <>
    {!date && data.latestReportDate < today &&
      <p className="notice">No report for today in these results. Latest report · {data.latestReportDate}</p>}
    <div className="grid">
      {data.records.map(item => <PriceCard key={item._id} item={item} today={today} historical={date} />)}
    </div>
  </>;
}

export default function Prices({ initial }) {
  const [query, setQuery] = useState(initial ? { commodity: initial } : {});
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion(v => v + 1);
  function search(values) {
    const filters = {};
    for (const [key, value] of Object.entries(values)) {
      if (value.trim()) filters[key] = value.trim();
    }
    setQuery(filters);
    setPage(1);
    refresh();
  }

  return <>
    <h2>Reference mandi prices</h2>
    <p>Government mandi reports are updated daily, not live trade quotes. Search “pulses” or “dal” for gram, lentil and dal reports. Leave the date blank for the latest reports. Check Marketplace for seller asking prices and stock.</p>
    <Form fields={fields} initial={{ commodity: initial }} label="Check prices" submit={search} />
    <Resource key={version} path={"market-prices?" + new URLSearchParams({ ...query, page })}>{data => <>
      <div className="results-bar">
        {data.source && <div>
          <p>Latest feed · <a href={data.sourceUrl} target="_blank" rel="noreferrer">{data.source}</a></p>
          {data.fetchedAt && <p className="listing-updated">Last successful update · {new Date(data.fetchedAt)
            .toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST</p>}
          <details>
            <summary>Data credits and licence</summary>
            <p>Directorate of Marketing and Inspection, 23 May 2013.{" "}
              <a href="https://www.data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi" target="_blank" rel="noreferrer">Current Daily Price of Various Commodities from Various Markets (Mandi)</a>.{" "}
              Open Government Data Platform India. Published under the{" "}
              <a href="https://www.data.gov.in/Godl" target="_blank" rel="noreferrer">Government Open Data License – India</a>.</p>
            <p>The daily feed omits units. We use the quintal convention for known bulk crops and skip conversions when the unit is uncertain.</p>
          </details>
        </div>}
        {(page > 1 || data.hasMore) && <nav aria-label="Price result pages">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page}</span>
          <button disabled={!data.hasMore} onClick={() => setPage(page + 1)}>Next</button>
        </nav>}
      </div>
      {data.limited && <p className="notice">The public DataKhoj export covers part of the government dataset. Some mandis may be missing.</p>}
      {data.status === "refreshing" && <p role="status" className="notice">
        Importing market reports. The first update can take a few minutes.{" "}
        <button className="text" onClick={refresh}>Check for updates</button>
      </p>}
      {data.status === "cached" && <p className="notice">The latest update failed.{" "}
        {data.records.length ? "Showing cached reports with their original dates." : "No cached reports match your search."}</p>}
      {(data.status !== "refreshing" || data.records.length > 0) && <Reports data={data} date={query.date} />}
    </>}</Resource>
  </>;
}
