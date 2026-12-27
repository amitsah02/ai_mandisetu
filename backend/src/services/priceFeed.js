import { setTimeout as pause } from "node:timers/promises";
import { z } from "zod";

const resource = "9ef84268-d588-465a-a308-a864a43d0070";
export const sourceUrl = "https://www.data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi";
export const sourceName = key => "AGMARKNET · data.gov.in" + (key ? "" : " via DataKhoj");

async function getJson(url, request) {
  const response = await request(url, { signal: AbortSignal.timeout(60000), redirect: "error" });
  if ([401, 403].includes(response.status)) throw new Error("ACCESS_DENIED");
  if (response.status === 429) throw new Error("RATE_LIMIT");
  if (response.status === 400 && url.hostname === "api.data.gov.in") {
    const message = await response.text();
    if (/api.?key|authorization/i.test(message)) throw new Error("ACCESS_DENIED");
  }
  if (!response.ok) throw new Error("PROVIDER_ERROR");
  const data = await response.json();
  if (data?.error || data?.status === "error") {
    if (/api.?key|authorization/i.test(data.error || data.message)) throw new Error("ACCESS_DENIED");
    throw new Error("PROVIDER_ERROR");
  }
  return data;
}

export async function fetchReports(key, request = fetch) {
  // The public export is limited. Use one download instead of polling the relay for every page.
  if (!key) {
    const url = new URL("https://datakhoj.in/api/resources/" + resource + "/download?format=json");
    const rows = await getJson(url, request);
    if (!Array.isArray(rows) || !rows.length || rows.length > 50000) throw new Error("INVALID_FEED");
    return rows;
  }
  const url = new URL("https://api.data.gov.in/resource/" + resource);
  const limit = 1000;
  url.search = new URLSearchParams({ "api-key": key, format: "json", limit });
  const rows = [];
  let total;
  do {
    if (rows.length) await pause(1000);
    url.searchParams.set("offset", rows.length);
    const data = await getJson(url, request);
    const count = Number(data?.total);
    if (!Number.isSafeInteger(count) || count < 1 || count > 50000 ||
        (total && count !== total) || (data.resourceId && data.resourceId !== resource) ||
        Number(data.offset ?? 0) !== rows.length || !Array.isArray(data.records) ||
        data.records.length !== Math.min(limit, count - rows.length)) {
      throw new Error("INCOMPLETE_FEED");
    }
    total = count;
    rows.push(...data.records);
  } while (rows.length < total);
  return rows;
}

const india = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
const reportDate = z.iso.date();
export const indiaDate = (date = new Date()) => india.format(date);
const clean = value => typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";

// The daily export omits units. Only infer quintals for weight-priced crops.
const bulkCrops = new Set([
  "wheat", "rice", "paddy", "maize", "bajra", "barley", "jowar", "ragi", "soyabean", "soybean",
  "groundnut", "mustard", "cotton", "gram", "bengal gram", "green gram", "black gram", "red gram",
  "lentil", "potato", "onion", "tomato", "cabbage", "carrot", "brinjal", "garlic", "ginger", "turmeric",
  "apple", "mango", "chilli", "sugar", "green chilli", "capsicum", "cucumber", "cucumbar",
  "bhindi", "ladies finger", "bitter gourd", "bottle gourd", "pumpkin", "radish", "raddish"
]);

// Exact wholesale commodity names from Agricultural Prices in India 2025 (see API_DOCUMENTATION.md).
const quintalNames = new Set([
  "copra", "niger seed(ramtil)", "sesamum(sesame,gingelly,til)", "sunflower/sunflower seed",
  "red gram/arhar/tur(whole)", "bengal gram dal(chana dal)", "red gram split/arhar dal/tur dal",
  "masur dal", "green gram dal(moong dal)", "black gram dal(urd dal)", "gur(jaggery)",
  "khandsari(desi khand)", "tapioca", "walnut", "black pepper", "cummin seed(jeera)",
  "guar seed(cluster beans seed)", "linseed", "castor seed", "methi seeds"
]);

const karnatakaCrops = new Set([
  "banana", "banana - green", "beans", "bunch beans", "green peas", "sweet potato", "snakeguard",
  "green avare(w)", "knool khol", "beetroot", "chikoos(sapota)", "safflower", "dry chillies",
  "chilly capsicum", "pineapple", "papaya", "drumstick", "cauliflower", "tamarind fruit"
]);

export function usesQuintals(commodity, state, market) {
  const name = commodity.toLowerCase();
  if (state === "Karnataka" && karnatakaCrops.has(name)) return true;
  if (state === "NCT of Delhi" && /^azadpur\b/i.test(market) && ["cauliflower", "green peas"].includes(name)) return true;
  if (name === "guava") return ["Himachal Pradesh", "Jammu and Kashmir"].includes(state);
  if (name === "pomegranate") return state === "Himachal Pradesh";
  return quintalNames.has(name) || bulkCrops.has(name.split("(")[0].trim());
}

export function normalizeReport(raw, today) {
  if (!raw || typeof raw !== "object") return null;
  const row = {};
  for (const [name, value] of Object.entries(raw)) {
    row[name.toLowerCase().replace(/_x0020_|[_ ]/g, "")] = value;
  }
  const identity = [row.state, row.district, row.market, row.commodity, row.variety, row.grade].map(clean);
  const [state, district, market, commodity, variety, grade] = identity;
  if (!state || !district || !market || !commodity || identity.some(s => s.length > 200)) return null;
  const date = clean(row.arrivaldate).replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1");
  if (!reportDate.safeParse(date).success || date > today) return null;
  if (row.currency && !["INR", "₹"].includes(clean(row.currency).toUpperCase())) return null;
  const label = clean(row.priceunit ?? row.unit).toLowerCase().replace(/^(inr|rs\.?|₹)\s*\/\s*/, "");
  const kg = ["kg", "kilogram"].includes(label);
  const weight = kg || ["q", "qtl", "quintal"].includes(label) || (!label && usesQuintals(commodity, state, market));
  const values = [row.minprice, row.maxprice, row.modalprice];
  if (!values.every(v => typeof v === "number" || /^\d+(\.\d+)?$/.test(clean(v)))) return null;
  const [min, max, modal] = values.map(v => Math.round(Number(v) * (kg ? 10000 : 100)) / 100);
  if (!(min > 0 && min <= modal && modal <= max && Number.isFinite(max))) return null;
  return { series: JSON.stringify(identity).toLowerCase(), state, district, market, commodity, variety,
    grade, date, min, max, modal, currency: "INR", unit: weight ? "quintal" : null,
    unitBasis: !weight ? "unknown" : label ? "reported" : "convention" };
}
