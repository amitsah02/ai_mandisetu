export const rupees = value => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 2
}).format(value);
export const kg = { kg: 1, quintal: 100, tonne: 1000 };
