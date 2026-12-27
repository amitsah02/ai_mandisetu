// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Assistant from "./Assistant";

const respond = (data, status = 200) => ({ ok: status < 400, status,
  json: async () => ({ success: status < 400, ...data }) });
const line = { productId: "lot-1", supplier: "Sample supplier (test data)", mandi: "Gaya",
  variety: "Local", grade: "A", kg: 300, price: 1200, unit: "quintal", goods: 3600, freight: 250 };
const fields = { commodity: "Potato", amount: 3, unit: "quintal", destination: "Patna" };
const planning = { kg: 300, destination: "Patna", today: "2026-12-27", stock: 500, plans: [
  { lines: [line], goods: 3600, freight: 250, total: 3850 }
], references: { "lot-1": { modal: 1100, market: "Gaya APMC", district: "Gaya", state: "Bihar",
  date: "2026-12-25", stale: true, source: "AGMARKNET" } } };
const result = { mode: "local", fields, missing: [], valid: true, warnings: [], explanation: "Matched eligible stock.", planning };
const send = text => {
  fireEvent.change(screen.getByLabelText("Your procurement request"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};

beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

test("sends Hinglish and Hindi, renders actual plan fields and dated reference safely", async () => {
  fetch.mockResolvedValueOnce(respond(result)).mockResolvedValueOnce(respond({ ...result, fields: { ...fields, amount: 50 } }));
  const openPlanner = vi.fn();
  render(<Assistant openPlanner={openPlanner} openSuppliers={vi.fn()} openCheckout={vi.fn()} draftRequest={vi.fn()} />);
  expect(screen.getByText("Tell me what you need to source.")).toBeTruthy();
  send("Mujhe 3 quintal aloo Patna mein chahiye");
  await screen.findByRole("heading", { name: "Sample supplier (test data)" });
  expect(screen.getAllByText("₹3,850.00")).toHaveLength(2);
  expect(screen.getByText("₹1,200.00/quintal")).toBeTruthy();
  expect(screen.getByText(/Government mandi reference · ₹1,100.00\/quintal/)).toBeTruthy();
  expect(screen.getByText(/Earlier or cached report/).textContent).toContain("2026-12-25");
  expect(screen.getByText(/not a guaranteed seller quotation/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Compare in Planner/ }));
  expect(openPlanner).toHaveBeenCalledWith(fields, planning);
  send("मुझे दरभंगा में ५० क्विंटल मक्का चाहिए।");
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ question: "मुझे दरभंगा में ५० क्विंटल मक्का चाहिए।" });
  expect(screen.getByText("Mujhe 3 quintal aloo Patna mein chahiye")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "New conversation" }));
  expect(screen.queryByText("Mujhe 3 quintal aloo Patna mein chahiye")).toBeNull();
});

test("asks only for missing fields and never assumes a quantity or destination", async () => {
  fetch.mockResolvedValueOnce(respond({ mode: "local", fields: { commodity: "Potato" }, missing: ["amount", "unit", "destination"],
    planning: null, lots: [], warnings: [] }));
  render(<Assistant />);
  send("Mujhe aloo chahiye");
  await screen.findByRole("button", { name: "Complete request" });
  expect(screen.getByText(/Please provide Quantity, Unit, Delivery city or district/)).toBeTruthy();
  expect(screen.getByLabelText("Unit").value).toBe("");
  expect(screen.queryByText(/Estimated landed cost/)).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("a requested budget and deadline cannot silently disappear on completion", async () => {
  fetch.mockResolvedValueOnce(respond({ mode: "local", fields, missing: ["budget", "days"], planning: null }));
  render(<Assistant />);
  send("3 quintals potatoes to Patna under my budget by Friday");
  const button = await screen.findByRole("button", { name: "Complete request" });
  expect(button.form.checkValidity()).toBe(false);
  fireEvent.click(button);
  expect(fetch).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText("Budget (₹)"), { target: { value: "4000" } });
  expect(button.form.checkValidity()).toBe(false);
  fireEvent.change(screen.getByLabelText("Maximum delivery days"), { target: { value: "3" } });
  expect(button.form.checkValidity()).toBe(true);
});

test("empty supplier plans show the backend reason without invented cards", async () => {
  fetch.mockResolvedValueOnce(respond({ ...result, planning: { ...planning, plans: [], reason: "No eligible lots meet the delivery window." } }));
  render(<Assistant draftRequest={vi.fn()} />);
  send("Find 3 quintals of potatoes for Patna");
  await screen.findByText("No eligible lots meet the delivery window.");
  expect(screen.queryByRole("heading", { name: "Sample supplier (test data)" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Review checkout" })).toBeNull();
});

test("a zero-stock response shows the API constraint and no supplier recommendation", async () => {
  fetch.mockResolvedValueOnce(respond({ mode: "local", fields, missing: [], valid: true, warnings: [], explanation: null,
    planning: { kg: 300, destination: "Patna", stock: 0, plans: [], reason: "No eligible stock meets delivery limits." }, lots: [] }));
  render(<Assistant draftRequest={vi.fn()} />);
  send("Find 3 quintals of potatoes for Patna");
  await screen.findByText("No eligible stock meets delivery limits.");
  expect(screen.queryByRole("heading", { name: /supplier/i })).toBeNull();
  expect(screen.queryByRole("button", { name: "Review checkout" })).toBeNull();
});

test("a failed request preserves buyer history and retries once without duplicate messages", async () => {
  fetch.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(respond(result));
  render(<Assistant />);
  send("Find 3 quintals of potatoes for Patna");
  await screen.findByRole("button", { name: "Retry request" });
  expect(screen.getByText("Find 3 quintals of potatoes for Patna")).toBeTruthy();
  expect(screen.queryByText("₹3,850.00")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Retry request" }));
  await screen.findAllByText("₹3,850.00");
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(screen.getAllByText("Find 3 quintals of potatoes for Patna")).toHaveLength(1);
});

test.each([[401, "session expired"], [403, "cannot use"], [429, "Too many requests"], [503, "unavailable"]])(
  "assistant %i reports an actionable error", async (status, message) => {
    fetch.mockResolvedValueOnce(respond({ message: "Request rejected" }, status));
    render(<Assistant />);
    send("Find 3 quintals of potatoes for Patna");
    expect((await screen.findByRole("alert")).textContent).toContain(message);
    expect(screen.getByRole("button", { name: "Retry request" })).toBeTruthy();
    expect(screen.getByText("Find 3 quintals of potatoes for Patna")).toBeTruthy();
  }
);

test("processing prevents double submission and checkout only navigates on explicit action", async () => {
  let resolveRequest;
  fetch.mockImplementationOnce(() => new Promise(resolve => { resolveRequest = resolve; }));
  const openCheckout = vi.fn();
  render(<Assistant openCheckout={openCheckout} />);
  send("Find 3 quintals of potatoes for Patna");
  expect(screen.getByRole("button", { name: "Send" }).disabled).toBe(true);
  expect(screen.getByText(/Checking eligible suppliers/)).toBeTruthy();
  expect(fetch).toHaveBeenCalledTimes(1);
  resolveRequest(respond(result));
  await screen.findByRole("button", { name: "Review checkout" });
  expect(openCheckout).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Review checkout" }));
  expect(openCheckout).toHaveBeenCalledWith(fields, planning);
  expect(fetch).toHaveBeenCalledTimes(1);
});
