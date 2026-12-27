import assert from "node:assert/strict";
import test from "node:test";
import { fetchReports, indiaDate, normalizeReport } from "../src/services/priceFeed.js";

const today = "2026-05-01";
const row = {
  State: "Bihar", District: "Patna", Market: " Test  mandi ", Commodity: "Potato",
  Grade: "FAQ", Variety: "Local", Arrival_Date: "30/04/2026",
  Min_Price: "900", Max_Price: "1100", Modal_Price: "1010.50"
};

test("direct and public sources accept their own JSON shapes and keep credentials server-side", async () => {
  const direct = await fetchReports("fixture", async (url, options) => {
    assert.equal(url.host, "api.data.gov.in");
    assert.equal(url.searchParams.get("api-key"), "fixture");
    assert.equal(options.redirect, "error");
    return Response.json({ total: "1", offset: 0, records: [row] });
  });
  const mirror = await fetchReports("", async url => {
    assert.equal(url.host, "datakhoj.in");
    assert.equal(url.searchParams.has("api-key"), false);
    return Response.json([row]);
  });
  assert.deepEqual(direct, [row]);
  assert.deepEqual(mirror, direct);
});

test("invalid key, quota, incomplete response and timeout fail without returning prices", async () => {
  for (const [status, code] of [[403, "ACCESS_DENIED"], [429, "RATE_LIMIT"]]) {
    await assert.rejects(fetchReports("invalid", async () => new Response(null, { status })), { message: code });
  }
  await assert.rejects(fetchReports("invalid", async () => Response.json({ error: "Invalid API key" }, { status: 400 })), /ACCESS_DENIED/);
  await assert.rejects(fetchReports("fixture", async () => Response.json({ total: 2, records: [row] })), /INCOMPLETE_FEED/);
  await assert.rejects(fetchReports("", async (url, { signal }) => {
    assert.ok(signal instanceof AbortSignal);
    throw new DOMException("Provider slow", "TimeoutError");
  }), { name: "TimeoutError" });
});

test("report dates use Indian time, malformed prices and future dates are rejected", () => {
  assert.equal(indiaDate(new Date("2026-04-30T18:30:00Z")), today);
  const item = normalizeReport(row, today);
  assert.equal(item.date, "2026-04-30");
  assert.equal(item.market, "Test mandi");
  assert.equal(item.modal, 1010.5);
  for (const patch of [{ Arrival_Date: "31/04/2026" }, { Arrival_Date: "02/05/2026" },
    { State: "" }, { Modal_Price: "NaN" }, { Min_Price: -1 }, { Max_Price: 100 }, { currency: "USD" }]) {
    assert.equal(normalizeReport({ ...row, ...patch }, today), null);
  }
});

test("kg and quintal prices normalize identically while ambiguous units remain unspecified", () => {
  const byKg = { ...row, unit: "kg", Min_Price: 9, Max_Price: 11, Modal_Price: 10.105 };
  assert.deepEqual(normalizeReport(byKg, today), normalizeReport({ ...row, unit: "quintal" }, today));
  assert.equal(normalizeReport({ ...row, Commodity: "Eggs" }, today).unit, null);
  assert.equal(normalizeReport({ ...row, unit: "bundle" }, today).unit, null);
});

test("unit conventions are scoped to documented crops and regions, with explicit units first", () => {
  const report = (Commodity, State, unit) => normalizeReport({ ...row, Commodity, State, unit }, today);
  assert.equal(report("Copra", "Kerala").unitBasis, "convention");
  assert.equal(report("Guava", "Himachal Pradesh").unit, "quintal");
  assert.equal(report("Guava", "Bihar").unit, null);
  assert.equal(report("Banana", "Karnataka").unit, "quintal");
  assert.equal(report("Banana", "Bihar").unit, null);
  assert.equal(report("Banana", "Bihar", "kg").unitBasis, "reported");
  assert.equal(report("Coconut", "Karnataka").unit, null);
  assert.equal(report("Wheat", "Bihar", "piece").unit, null);
});
