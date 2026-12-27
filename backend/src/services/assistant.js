import { z } from "zod";
import { indiaDate } from "./priceFeed.js";
import { planForBuyer, plannerFields } from "./procurement.js";
import { same } from "./orders.js";
import { toKg } from "./inventory.js";
import { geminiFields } from "./gemini.js";

const name = z.string().trim().min(1).max(80).regex(/^\p{L}[\p{L}\p{M}\d .'-]*$/u);
export const requirement = z.strictObject({
  commodity: name, destination: name, amount: plannerFields.amount.max(10000000),
  unit: plannerFields.unit, budget: plannerFields.budget, days: plannerFields.days.optional(), grade: plannerFields.grade
});
const extracted = requirement.omit({ grade: true }).partial();

const crops = {
  Potato: /\b(potato(es)?|aloo|alu)\b|आलू/, Tomato: /\b(tomato(es)?|tamatar)\b|टमाटर/,
  Onion: /\b(onions?|pyaa?[jz])\b|प्याज़?/, Wheat: /\b(wheat|gehu[nm]?)\b|गेह[ूु][ँं]?/,
  Rice: /\b(rice|chawal)\b|चावल/, Maize: /\b(maize|corn|makka|makai)\b|मक्का|मकई/,
  Mustard: /\b(mustard|sarson)\b|सरसों/, Garlic: /\b(garlic|lahsun)\b|लहसुन/
};
const cities = {
  Madhubani: /\bmadhubani\b|मधुबनी/, Patna: /\bpatna\b|पटना/, Gaya: /\bgaya\b|गया/,
  Muzaffarpur: /\bmuzaffarpur\b|मुजफ्फरपुर/, Darbhanga: /\bdarbhanga\b|दरभंगा/,
  Purnia: /\bpurn(ea|ia)\b|पूर्णिया/, Bhagalpur: /\bbhagalpur\b|भागलपुर/,
  Delhi: /\bdelhi\b|दिल्ली/, Kolkata: /\bkolkata\b|कोलकाता/, Ranchi: /\branchi\b|रांची/
};
const weights = {
  kg: /(?<![a-z])(kg|kilo(gram)?)s?\b|किलो|किग्रा/,
  quintal: /(?<![a-z])(quintal|qtl)s?\b|क्विंटल|क्विन्टल/,
  tonne: /(?<![a-z])(ton(ne)?s?|mt)\b|(?<![\p{L}\p{M}])टन(?![\p{L}\p{M}])/u
};
const budgetPattern = /(?:₹|\brs\.?|\binr|budget(?: of| is)?|बजट|under|below|up to)\s*[:=]?\s*([+-]?[\d,.]+)\s*(lakhs?|lacs?|लाख|crores?|करोड़?|thousand|हजार|k\b)?|([+-]?[\d,.]+)\s*(lakhs?|lacs?|लाख|crores?|करोड़?|rupees?|rs\b|रुपये|रुपए|हजार)/g;
const perUnit = /(?:\/|\bper\b|प्रति)\s*(?:kgs?|kilos?|qtl|quintals?|tonnes?|किलो|टन|क्विंटल)/g;
const deadlinePattern = /(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})|([+-]?\d+(?:\.\d+)?)\s*(days?\b|weeks?\b|din\b|दिनों|दिन|हफ्ते|सप्ताह)|\btomorrow\b|कल तक/g;

function multiplier(scale) {
  if (/crore|करोड/.test(scale)) return 10000000;
  if (/la[ck]|लाख/.test(scale)) return 100000;
  if (/thousand|हजार|^k$/.test(scale)) return 1000;
  return 1;
}

function daysUntil(date, today) {
  const iso = date.includes("/") ? date.split("/").reverse().join("-") : date;
  if (z.iso.date().safeParse(iso).success) return (Date.parse(iso) - Date.parse(today)) / 86400000;
}

function number(raw) {
  const value = raw.trim().replace(/[.,]$/, "");
  if (value.includes(",") && !/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(value)) return NaN;
  return Number(value.replaceAll(",", ""));
}

function readQuestion(input, today) {
  const line = input.normalize().toLowerCase().replace(/[०-९]/g, n => n.charCodeAt(0) - 2406);
  const fields = {};
  const unclear = new Set();
  function select(key, values) {
    if (!values.length) return;
    if (values.length === 1 && values[0] != null && requirement.shape[key].safeParse(values[0]).success) {
      fields[key] = values[0];
    } else unclear.add(key);
  }

  // Remove dates and currency before looking for a weight.
  const days = [], budgets = [];
  const remaining = line.replace(deadlinePattern, (_, date, count, unit) => {
    const length = /week|हफ्ते|सप्ताह/.test(unit) ? 7 : 1;
    days.push(date ? daysUntil(date, today) : Number(count || 1) * length);
    return " ";
  }).replace(budgetPattern, (_, before, scale, after, suffix) => {
    budgets.push(number(before || after) * multiplier(scale || suffix));
    return " ";
  }).replace(perUnit, () => {
    // The Planner accepts only a total landed budget.
    budgets.push(NaN);
    return " ";
  });
  select("days", days);
  select("budget", budgets);
  for (const [key, options] of Object.entries({ commodity: crops, destination: cities, unit: weights })) {
    select(key, Object.keys(options).filter(label => options[label].test(remaining)));
  }
  const amounts = remaining.match(/[+-]?\s*(?:\d[\d,]*(?:\.\d+)?|\.\d+)/g) || [];
  select("amount", amounts.map(number));
  const required = new Set(["commodity", "amount", "unit", "destination", ...unclear]);
  if (/₹|\bbudget\b|बजट|रुप|लाख|\binr\b|\brs\b/.test(line)) required.add("budget");
  if (/\b(by|deadline|today|days?|weeks?|din)\b|दिन|आज|तारीख|हफ्ते|सप्ताह/.test(line)) required.add("days");
  return { fields, unclear, required };
}

export function parseRequest(input, today = indiaDate()) {
  return readQuestion(input, today).fields;
}

function consistent(output, question, fields, unclear) {
  return Object.entries(output.fields).every(([key, value]) => {
    if (unclear.has(key)) return false;
    if (key in fields) return same(value, fields[key]);
    const quote = output.evidence[key];
    return quote && question.includes(quote);
  });
}

export async function extractRequest(question, useGemini, request = fetch) {
  const today = indiaDate();
  const { fields, unclear, required } = readQuestion(question, today);
  const result = { mode: "local", fields };
  if (useGemini) {
    const output = await geminiFields(question, today, extracted, request);
    if (output.fallback) result.fallback = output.fallback;
    else if (!consistent(output, question, fields, unclear)) result.fallback = "invalid_response";
    else {
      result.mode = "Gemini";
      result.fields = { ...output.fields, ...fields };
    }
  }
  const parsed = result.fields;
  if (parsed.amount && parsed.unit) {
    try { toKg(parsed.amount, parsed.unit); }
    catch { delete parsed.amount; }
  }
  result.missing = [...required].filter(key => !(key in parsed));
  return result;
}

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

function explain({ plans, reason, stock }, budget) {
  const best = plans[0];
  if (!best) return reason;
  const split = best.lines.map(line => line.supplier + " (" + line.kg + " kg)").join(", ");
  return "Buy from " + split + ". This plan meets the quantity, minimum orders and delivery window " +
    "at the lowest estimated cost among the combinations compared. " +
    "Goods " + rupees.format(best.goods) + " plus estimated freight " + rupees.format(best.freight) +
    " gives a landed estimate of " + rupees.format(best.total) +
    (budget ? " within your " + rupees.format(budget) + " budget" : "") +
    ". Eligible stock is " + stock + " kg.";
}

export async function recommend(buyerId, input) {
  const parsed = input.fields ? { mode: "manual", fields: input.fields, missing: [] }
    : await extractRequest(input.question, input.useGemini);
  const warnings = [];
  if (parsed.fallback && parsed.fallback !== "unconfigured") console.warn("Gemini extraction failed", parsed.fallback);
  if (parsed.missing.length) {
    if (parsed.missing.includes("budget")) warnings.push("Enter a total landed budget between ₹0.01 and ₹10 lakh.");
    if (parsed.missing.includes("days")) warnings.push("Choose a delivery window of 1 to 365 days.");
    if (parsed.missing.includes("amount")) warnings.push("Use one quantity equal to 1–10,000,000 whole kg.");
    return { ...parsed, valid: false, warnings, explanation: null, planning: null, lots: [] };
  }

  const fields = requirement.parse(parsed.fields);
  const days = fields.days ?? 365;
  const { planning, lots } = await planForBuyer(buyerId, { ...fields, days });
  if (!fields.days) warnings.push("No deadline specified. The search covers up to 365 days.");
  if (planning.limited) warnings.push("The Planner compared up to 16 lots.");
  const reports = planning.plans.flatMap(p => p.lines.map(line => planning.references[line.productId]));
  if (reports.some(r => !r)) warnings.push("Some lots have no comparable mandi report.");
  if (reports.some(r => r?.stale || r?.cached)) warnings.push("Some mandi reports are older or cached. Check the dates.");
  const matching = lots.filter(p => (!fields.grade || same(p.grade, fields.grade)) &&
    same(p.destination, fields.destination) && p.deliveryDays <= days &&
    p.availableKg >= p.minKg && p.minKg <= planning.kg);
  return { ...parsed, valid: true, warnings, explanation: explain(planning, fields.budget),
    planning, lots: matching.slice(0, 30) };
}
