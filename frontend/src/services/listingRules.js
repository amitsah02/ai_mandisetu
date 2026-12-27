import { kg } from "./units";

// Limits match the backend validation in productController.js and validation.js.
export const httpsLink = link => /^https:\/\/\S+$/i.test(link) && URL.canParse(link);
export const maxKg = 10000000;
const maxMoney = 1000000;
// A lot is low when fewer than two minimum orders remain.
export const isLowStock = p => p.availableKg < p.minKg * 2;
const hasTwoDecimals = n => Math.abs(Math.round(n * 100) - n * 100) < 1e-6;

// Whole kilograms for an amount in kg, quintal or tonne; null when it isn't a whole number of kg.
export function toKg(amount, unit) {
  const value = Number(amount) * kg[unit];
  return Math.abs(value - Math.round(value)) < 1e-7 ? Math.round(value) : null;
}

function quantityError(amount, unit, label) {
  if (String(amount).trim() === "") return `Enter the ${label}.`;
  const value = Number(amount);
  if (!(value > 0)) return `The ${label} must be more than zero.`;
  const total = toKg(value, unit);
  if (!total) return `The ${label} must come to a whole number of kilograms.`;
  if (total > maxKg) return `The ${label} can be at most 10,000 tonnes.`;
  return "";
}

function moneyError(amount, label, allowZero) {
  if (String(amount).trim() === "") return `Enter the ${label}.`;
  const value = Number(amount);
  if (!(allowZero ? value >= 0 : value > 0)) return allowZero ? `The ${label} can’t be negative.` : `The ${label} must be more than zero.`;
  if (value > maxMoney) return `The ${label} can be at most ₹10,00,000.`;
  if (!hasTwoDecimals(value)) return "Use at most two decimal places.";
  return "";
}

// Returns field errors, and the API request body when there are none.
export function validateListing(v) {
  const errors = {};
  for (const [field, label] of [["commodity", "commodity"], ["variety", "variety"], ["grade", "grade"], ["destination", "delivery city"]]) {
    const value = v[field].trim();
    if (!value) errors[field] = `Enter the ${label}.`;
    else if (value.length > 150) errors[field] = "Use 150 characters or fewer.";
  }
  errors.quantity = quantityError(v.quantity, v.quantityUnit, "quantity");
  errors.minQty = quantityError(v.minQty, v.minUnit, "minimum order");
  const quantityKg = toKg(v.quantity, v.quantityUnit);
  const minKg = toKg(v.minQty, v.minUnit);
  if (!errors.quantity && !errors.minQty && minKg > quantityKg) {
    errors.minQty = "The minimum order can’t be more than the quantity you’re listing.";
  }
  errors.price = moneyError(v.price, "asking price");
  errors.freight = moneyError(v.freight, "freight estimate", true);
  const days = Number(v.deliveryDays);
  if (String(v.deliveryDays).trim() === "") errors.deliveryDays = "Enter the delivery time in days.";
  else if (!Number.isInteger(days) || days < 1 || days > 365) errors.deliveryDays = "Use a whole number of days from 1 to 365.";
  if (v.image && (!httpsLink(v.image) || v.image.length > 1200)) errors.image = "Use a full https:// link, or leave it empty.";

  for (const key of Object.keys(errors)) if (!errors[key]) delete errors[key];
  if (Object.keys(errors).length) return { errors };
  return { errors, body: {
    commodity: v.commodity.trim(), variety: v.variety.trim(), grade: v.grade.trim(),
    price: Number(v.price), unit: v.priceUnit, minKg, openingKg: quantityKg,
    destination: v.destination.trim(), freight: Number(v.freight), deliveryDays: days,
    ...(v.image && { image: v.image })
  } };
}
