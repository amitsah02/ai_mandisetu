// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import Prices from "./Prices";
import { useMarketDay } from "../services/useMarketDay";

const today = "2026-05-07";
const item = {
  _id: "report", state: "Bihar", district: "Purnia", market: "Gulabbagh", commodity: "Potato",
  variety: "Local", grade: "FAQ", date: today, stale: false, unit: "quintal",
  min: 900, max: 1200, modal: 1050.75, perKg: { modal: 10.5075 }, source: "AGMARKNET", unitBasis: "convention"
};
const respond = data => fetch.mockResolvedValueOnce({ ok: true, json: async () => ({
  success: true, available: true, today, source: "AGMARKNET", sourceUrl: "https://data.gov.in/",
  records: [item], latestReportDate: today, ...data
}) });
const click = name => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("an open page rolls over at midnight in India", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(today + "T23:59:59+05:30"));
  const { result } = renderHook(() => useMarketDay(today));
  expect(result.current).toBe(today);
  act(() => vi.advanceTimersByTime(1000));
  expect(result.current).toBe("2026-05-08");
});

test("loads government prices with date, source, units and the assistant's commodity", async () => {
  respond({ hasMore: true });
  render(<Prices initial="Potato" />);
  expect(screen.getByText(/Search “pulses” or “dal”/)).toBeTruthy();
  expect(screen.getByText(/updated daily, not live trade quotes/)).toBeTruthy();
  expect(screen.getByText("Loading…")).toBeTruthy();
  const card = await screen.findByRole("article");
  expect(card.textContent).toContain("Source · AGMARKNET");
  expect(card.textContent).toContain("Unit based on wholesale reporting conventions");
  expect(fetch.mock.calls[0][0]).toContain("/api/market-prices?commodity=Potato");
  expect(screen.getByRole("link", { name: "AGMARKNET" }).href).toBe("https://data.gov.in/");
  for (const value of ["Potato", "Gulabbagh", "₹900.00", "₹1,200.00", "₹1,050.75", "quintal", "₹10.5075", today, "Reported today"]) {
    expect(card.textContent).toContain(value);
  }
  respond({ records: [] });
  click("Next");
  await screen.findByText("No reported prices for this search");
  expect(fetch.mock.calls[1][0]).toContain("commodity=Potato&page=2");
});

test("old cached reports keep their date and a date search never claims a missing report today", async () => {
  const date = "2026-05-04";
  const report = { status: "cached", latestReportDate: date, records: [{ ...item, date, stale: true }] };
  respond(report);
  render(<Prices />);
  await screen.findByText(/Showing cached reports/);
  expect(screen.getByText(/No report for today/)).toBeTruthy();
  expect(screen.getByText(date)).toBeTruthy();
  expect(screen.queryByText("Reported today")).toBeNull();
  const fields = { Commodity: "Potato", State: "Bihar", District: "Purnia", Mandi: "Gulabbagh", "Report date": date };
  for (const [field, value] of Object.entries(fields)) {
    fireEvent.change(screen.getByLabelText(field), { target: { value } });
  }
  respond(report);
  click("Check prices");
  await screen.findByText("Earlier report");
  expect(screen.queryByText(/No report for today/)).toBeNull();
  expect(Object.fromEntries(new URL(fetch.mock.calls[1][0]).searchParams)).toEqual({
    commodity: "Potato", state: "Bihar", district: "Purnia", mandi: "Gulabbagh", date, page: "1"
  });
});

test("checks an ongoing import again and skips conversions for unconfirmed units", async () => {
  respond({ available: false, status: "refreshing", records: [] });
  render(<Prices />);
  await screen.findByText(/first update can take a few minutes/);
  expect(screen.queryByText(/Government data is unavailable/)).toBeNull();
  respond({ records: [{ ...item, source: "Other source", perKg: null, unit: null }] });
  click("Check for updates");
  const card = await screen.findByRole("article");
  expect(fetch.mock.calls[1][0]).toBe(fetch.mock.calls[0][0]);
  expect(card.textContent).toContain("Unit unspecified");
  expect(card.textContent).toContain("Other source");
  expect(card.textContent).not.toMatch(/quintal|kg/);
});

test("a connection error permits retry and unavailable data shows no example price", async () => {
  fetch.mockRejectedValueOnce(new Error("offline"));
  render(<Prices />);
  await screen.findByRole("alert");
  fetch.mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) });
  click("Retry");
  await screen.findByText(/Unable to load mandi prices/);
  respond({ available: false, records: [] });
  click("Retry");
  await screen.findByText(/Government data is unavailable/);
  expect(screen.queryByText(/₹/)).toBeNull();
});
