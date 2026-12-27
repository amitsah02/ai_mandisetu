import { MarketPrice, PriceSync } from "../models/MarketPrice.js";
import { fetchReports, indiaDate, normalizeReport, sourceName, sourceUrl, usesQuintals } from "./priceFeed.js";

const syncId = "agmarknet";
const pageSize = 24;

function failure(error) {
  if (error.name === "TimeoutError") return "TIMEOUT";
  if (error instanceof SyntaxError) return "INVALID_FEED";
  if (error.cause?.code) return "NETWORK";
  const codes = ["ACCESS_DENIED", "RATE_LIMIT", "INCOMPLETE_FEED", "INVALID_FEED", "PROVIDER_ERROR"];
  return codes.includes(error.message) ? error.message : "UPDATE_FAILED";
}

async function download(key, request) {
  try {
    return { rows: await fetchReports(key, request), source: sourceName(key) };
  } catch (error) {
    const reason = failure(error);
    if (!key || ["ACCESS_DENIED", "RATE_LIMIT"].includes(reason)) throw error;
    // Never send the government credential to the independent relay.
    return { rows: await fetchReports("", request), source: sourceName(""), fallback: reason };
  }
}

export async function refreshPrices(key = process.env.DATA_GOV_API_KEY?.trim(), request = fetch) {
  const attemptedAt = new Date();
  const runningUntil = new Date(attemptedAt.getTime() + 60 * 60000);
  // A single database lease covers concurrent startup and scheduled imports.
  try {
    await PriceSync.findOneAndUpdate({ _id: syncId, runningUntil: { $not: { $gt: attemptedAt } } },
      { $set: { attemptedAt, runningUntil } }, { upsert: true });
  } catch (error) {
    if (error.code === 11000) return;
    throw error;
  }
  const lease = { _id: syncId, attemptedAt };
  try {
    const { rows, source, fallback } = await download(key, request);
    const fetchedAt = new Date();
    const today = indiaDate(fetchedAt);
    const reports = new Map();
    for (const raw of rows) {
      const item = normalizeReport(raw, today);
      if (!item) continue;
      reports.set(item.series + item.date, item);
    }
    if (!reports.size) throw new Error("INVALID_FEED");
    const limited = !key || Boolean(fallback);
    // During a fallback an existing direct report for the same day takes priority.
    const operator = fallback ? "$setOnInsert" : "$set";
    const writes = Array.from(reports.values(), item => ({
      updateOne: { filter: { series: item.series, date: item.date },
        update: { [operator]: { ...item, source, fetchedAt } }, upsert: true }
    }));
    const result = await MarketPrice.bulkWrite(writes, { ordered: false });
    await PriceSync.updateOne(lease, { $set: { fetchedAt, source, limited, error: null, runningUntil: null } });
    return { imported: result.modifiedCount + result.upsertedCount };
  } catch (error) {
    const code = failure(error);
    await PriceSync.updateOne(lease, { $set: { error: code, runningUntil: null } });
    return { error: code };
  }
}

export async function updatePricesOnStartup() {
  const last = await PriceSync.findById(syncId).lean();
  if (last?.fetchedAt && indiaDate(last.fetchedAt) === indiaDate() &&
      last.source === sourceName(process.env.DATA_GOV_API_KEY?.trim())) return;
  if (last?.attemptedAt && Date.now() - last.attemptedAt < 30 * 60000) return;
  return refreshPrices();
}

function comparable(row) {
  return row.unit === "quintal" && (row.unitBasis === "reported" || usesQuintals(row.commodity, row.state, row.market));
}

function present({ series: _series, ...row }, today) {
  const perKg = comparable(row) ? {
    min: Math.round(row.min * 100) / 10000, max: Math.round(row.max * 100) / 10000,
    modal: Math.round(row.modal * 100) / 10000
  } : null;
  return { ...row, unit: perKg ? "quintal" : null, unitBasis: row.unitBasis ?? (perKg ? "convention" : "unknown"),
    perKg, stale: row.date !== today };
}

const marketName = name => name.trim().toLowerCase().replace(/\s+apmc$/, "");
const gradeName = grade => grade.trim().toLowerCase().replace(/^grade\s+/, "");

// Look up reports only after the planner has finished pricing and allocating seller lots.
export async function plannerReferences(plans, commodity, today) {
  const lines = plans.flatMap(plan => plan.lines);
  if (!lines.length) return {};
  const names = new Set(lines.map(line => marketName(line.mandi)));
  const markets = [...names].map(name => new RegExp("^" + RegExp.escape(name) + "(?: APMC)?$", "i"));
  const [reports, sync] = await Promise.all([
    MarketPrice.find({ commodity: new RegExp("^" + RegExp.escape(commodity) + "$", "i"),
      market: { $in: markets }, date: { $lte: today } })
      .select("-_id market district state commodity variety grade modal unit unitBasis currency date source")
      .sort({ date: -1 }).maxTimeMS(2000).lean(),
    PriceSync.findById(syncId).maxTimeMS(2000).lean()
  ]);
  const references = {};
  for (const line of lines) {
    const local = reports.filter(r => marketName(r.market) === marketName(line.mandi));
    // Seller profiles hold a mandi name only. Never guess between namesakes.
    if (new Set(local.map(r => r.state + "|" + r.district)).size !== 1) continue;
    const report = local.find(r => r.variety && r.grade &&
      r.variety.toLowerCase() === line.variety.toLowerCase() && gradeName(r.grade) === gradeName(line.grade));
    if (!report || !comparable(report) || report.currency !== "INR" || !report.source || !(report.modal > 0)) continue;
    references[line.productId] = { ...report, stale: report.date !== today, cached: Boolean(sync?.error) };
  }
  return references;
}

const pulseNames = /\b(?:pulses?|gram|dal|lentil|chana|moong|urd|arhar|tur|masur|peas?)\b/i;

export async function referencePrices({ state, district, mandi, commodity, date, page = 1 }) {
  const match = {};
  for (const [field, value] of Object.entries({ state, district, market: mandi, commodity })) {
    if (value) match[field] = field === "commodity" && /^(pulses?|dals?)$/i.test(value.trim())
      ? pulseNames : new RegExp(RegExp.escape(value), "i");
  }
  // Keep each mandi's last report even when other mandis have reported more recently.
  const latest = date ? [{ $match: { date } }] : [
    { $sort: { series: 1, date: -1 } },
    { $group: { _id: "$series", report: { $first: "$$ROOT" } } },
    { $replaceWith: "$report" }
  ];
  const [sync, [result]] = await Promise.all([
    PriceSync.findById(syncId).lean(),
    MarketPrice.aggregate([...latest, { $match: match },
      { $sort: { date: -1, market: 1, commodity: 1, _id: 1 } },
      { $facet: {
        newest: [{ $limit: 1 }, { $project: { date: 1 } }],
        rows: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize + 1 }]
      } }
    ]).allowDiskUse(true)
  ]);
  const today = indiaDate();
  const available = Boolean(sync?.fetchedAt || result.newest.length);
  const status = sync?.runningUntil > new Date() ? "refreshing" : !available ? "unavailable"
    : sync?.error || sync?.runningUntil ? "cached" : "ok";
  const latestReportDate = result.newest[0]?.date ?? null;
  return {
    available, status, source: sync?.source ?? sourceName(process.env.DATA_GOV_API_KEY?.trim()), sourceUrl,
    limited: Boolean(sync?.limited), fetchedAt: sync?.fetchedAt ?? null, today, latestReportDate,
    stale: latestReportDate ? latestReportDate !== today : null, page, hasMore: result.rows.length > pageSize,
    records: result.rows.slice(0, pageSize).map(item => present(item, today))
  };
}
