// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Planner from "./Planner";
import { api } from "../services/api";

vi.mock("../services/api", () => ({ api: vi.fn() }));
afterEach(() => {
  cleanup();
  api.mockReset();
});

function compare(plans, references) {
  const initial = { commodity: "Potato", amount: 10, unit: "quintal", destination: "Gaya", days: 3 };
  api.mockResolvedValueOnce({ kg: 1000, destination: "Gaya", plans, references, today: "2026-12-16" });
  render(<Planner initial={initial} />);
  fireEvent.click(screen.getByRole("button", { name: "Compare suppliers" }));
  expect(api).toHaveBeenCalledWith("planner", initial);
}

const seller = {
  productId: "a", supplier: "Alpha", mandi: "Balliah", variety: "Local", grade: "Grade C",
  kg: 1000, price: 10, unit: "kg", goods: 10000, freight: 1000, deliveryDays: 2, version: "2026-12-16T10:00:00.000Z"
};
const report = {
  market: "Balliah APMC", district: "Begusarai", state: "Bihar", source: "AGMARKNET",
  date: "2026-12-16", modal: 800, unit: "quintal", currency: "INR", stale: false
};

test("mandi prices are comparable but checkout uses only the original seller quote", async () => {
  const contact = { phone: "9876543210", address: "Test market" };
  api.mockResolvedValue({ delivery: contact });
  compare([{ total: 11000, lines: [{ ...seller }] }], { a: report });
  const card = await screen.findByRole("article");
  for (const text of ["Seller asking price", "₹10.00/kg", "₹1,000.00/quintal", "Mandi modal price",
    "₹800.00/quintal", "AGMARKNET", report.date, "Reported today", "Estimated landed cost · ₹11,000.00"]) {
    expect(card.textContent).toContain(text);
  }
  fireEvent.click(screen.getByText("Review checkout"));
  fireEvent.click(await screen.findByText("Confirm order"));
  await screen.findByText(/Order placed/);
  expect(api).toHaveBeenLastCalledWith("orders", { ...contact, destination: "Gaya", lines: [
    { productId: "a", kg: 1000, price: 10, unit: "kg", freight: 1000, version: seller.version }
  ] });
});

test("an older cached report keeps its date and tonne conversion keeps fractional paise", async () => {
  const tonne = { ...seller, unit: "tonne", price: 10000.01, goods: 10000.01 };
  compare([{ total: 11000.01, lines: [tonne] }], { a: { ...report, date: "2026-12-15", cached: true } });
  const card = await screen.findByRole("article");
  expect(card.textContent).toContain("₹1,000.001/quintal");
  expect(card.textContent).toContain("2026-12-15 · Earlier report · Cached");
  expect(card.textContent).not.toContain("Reported today");
});

test("editing a requirement removes the previous checkout", async () => {
  api.mockResolvedValue({ delivery: {} });
  compare([{ total: 11000, lines: [seller] }]);
  const review = await screen.findByText("Review checkout");
  expect(screen.getByText("No matching report")).toBeTruthy();
  expect(api).toHaveBeenCalledTimes(1);
  fireEvent.click(review);
  await screen.findByText("Confirm order");
  expect(api).toHaveBeenLastCalledWith("orders");
  fireEvent.change(screen.getByLabelText("Quantity"), { target: { value: "20" } });
  expect(screen.queryByText("Confirm order")).toBeNull();
  expect(screen.queryByText("Review checkout")).toBeNull();
});

test("a shortage does not load order history or offer checkout", async () => {
  compare([]);
  await screen.findByText(/1000 kg to Gaya/);
  expect(api).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Review checkout")).toBeNull();
});
