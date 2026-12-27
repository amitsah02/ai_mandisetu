// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import CapitalMandis from "./components/CapitalMandis";
import { loginWithGoogle } from "./services/googleAuth";
import { commodityPhoto, commodityPhotos } from "./services/commodityImages";

vi.mock("./services/googleAuth", () => ({ loginWithGoogle: vi.fn(), hasGoogleRedirect: () => false }));

const email = "member@example.org";
const identity = { email, firebaseToken: "test-firebase" };
const session = { token: "test-session", user: { id: "original", name: "Member", email } };
const profile = {
  capabilities: {
    buying: { enabled: true }, selling: { status: "approved" },
    transport: { status: "pending" }, admin: { enabled: false }
  },
  methods: { google: true, password: true }
};
const respond = (data, status = 200) => fetch.mockResolvedValueOnce({
  ok: status < 400, status, json: async () => ({ success: status < 400, ...data })
});
const click = text => fireEvent.click(screen.getByRole("button", { name: text }));
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const google = () => click("Continue with Google");
const fillPassword = () => {
  type("New password", "sample-new-password");
  type("Confirm password", "sample-new-password");
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  loginWithGoogle.mockResolvedValue(identity);
});
afterEach(() => {
  cleanup();
  sessionStorage.removeItem("signedIn");
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

test("one linking screen, wrong password retry, dashboard and future direct Google login", async () => {
  respond({ code: "ACCOUNT_LINK_REQUIRED" }, 409);
  respond({ code: "INVALID_PASSWORD" }, 401);
  respond(session);
  respond(profile);
  render(<App />);
  google();
  await screen.findByText("Confirm it’s you");
  expect(screen.queryByRole("alert")).toBeNull();
  type("Current MandiSetu password", "incorrect");
  click("Connect Google and sign in");
  await screen.findByRole("alert");
  type("Current MandiSetu password", "sample-password");
  click("Connect Google and sign in");
  await screen.findByText("Approved");
  expect(screen.getByRole("heading", { name: "Seller dashboard" })).toBeTruthy();
  expect(location.pathname).toBe("/dashboard/seller");
  click("Overview");
  expect(screen.getByText("Under review")).toBeTruthy();
  expect(fetch.mock.calls[2][0]).toMatch(/google\/link$/);
  expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({ firebaseToken: identity.firebaseToken, password: "sample-password" });
  expect(loginWithGoogle).toHaveBeenCalledTimes(1);
  click("Sign out");
  respond(session);
  respond(profile);
  google();
  await screen.findByText("Approved");
  expect(screen.queryByText("Confirm it’s you")).toBeNull();
  expect(localStorage.length + sessionStorage.length).toBe(0);
});

test("popup cancellation is friendly and a true collision never posts a link", async () => {
  loginWithGoogle.mockRejectedValueOnce({ code: "auth/popup-closed-by-user" });
  render(<App />);
  google();
  await screen.findByText(/sign-in cancelled/);
  expect(fetch).not.toHaveBeenCalled();
  respond({ code: "GOOGLE_CONFLICT", message: "Account identity mismatch" }, 409);
  google();
  await screen.findByText(/kept your accounts separate/);
  expect(screen.queryByText(/identity mismatch/)).toBeNull();
  expect(screen.getByLabelText("Email address").value).toBe(email);
  respond(session);
  respond(profile);
  type("Password", "sample-password");
  click("Sign in");
  await screen.findByText("Approved");
  expect(fetch.mock.calls[1][0]).toMatch(/auth\/login$/);
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ email, password: "sample-password" });
});

test("forgot password from linking sends only the email", async () => {
  render(<App />);
  respond({ code: "ACCOUNT_LINK_REQUIRED" }, 409);
  google();
  await screen.findByText("Confirm it’s you");
  click("Forgot password?");
  respond({});
  click("Send reset link");
  await screen.findByText(/a link will arrive/);
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ email });
});

test("reset validates matching passwords, then returns to sign in", async () => {
  render(<App resetToken="sample-reset" />);
  fillPassword();
  type("Confirm password", "different-password");
  click("Save password");
  expect(fetch).not.toHaveBeenCalled();
  fillPassword();
  respond({});
  click("Save password");
  await screen.findByText(/Password updated/);
  expect(fetch.mock.calls[0][0]).toMatch(/password\/reset$/);
});

test("Google-only user confirms Google again to add password, dashboard refreshes", async () => {
  respond(session);
  respond({ ...profile, methods: { google: true, password: false } });
  render(<App />);
  google();
  await screen.findByText("Signed in successfully.");
  click("Profile");
  click("Set password");
  fillPassword();
  respond({ ...session, token: "rotated-session" });
  respond(profile);
  click("Verify with Google and save");
  await screen.findByText("Password enabled");
  expect(loginWithGoogle).toHaveBeenCalledTimes(2);
  const call = path => fetch.mock.calls.find(([url, options]) => url.endsWith(path) && options.headers.Authorization);
  expect(call("auth/password/google")[1].headers.Authorization).toBe("Bearer test-session");
  expect(fetch.mock.calls.filter(([url]) => url.endsWith("profiles/me")).at(-1)[1].headers.Authorization).toBe("Bearer rotated-session");
});

test("signup automatically reaches the dashboard and admin capabilities take priority", async () => {
  render(<App />);
  click("Create an account");
  type("Full name", "Member");
  expect(screen.queryByLabelText("Mobile number")).toBeNull();
  type("Email address", email);
  fillPassword();
  respond(session, 201);
  respond({ ...profile, capabilities: { ...profile.capabilities, admin: { enabled: true } } });
  click("Create account");
  await waitFor(() => expect(location.pathname).toBe("/dashboard/admin"));
  expect(await screen.findByRole("heading", { name: "Admin overview" })).toBeTruthy();
  expect(fetch.mock.calls[0][0]).toMatch(/auth\/register$/);
});

test.each([
  ["buyer", "pending", "not_applied"],
  ["transporter", "suspended", "approved"]
])("routes an authenticated %s by approved capabilities", async (area, selling, transport) => {
  render(<App />);
  respond(session);
  respond({
    ...profile,
    capabilities: { ...profile.capabilities, selling: { status: selling }, transport: { status: transport } }
  });
  google();
  await screen.findByText("Signed in successfully.");
  expect(location.pathname).toBe("/dashboard/" + area);
  expect(screen.queryByText("Administrator")).toBeNull();
});

test("service and connection failures offer a retry without exposing backend errors", async () => {
  render(<App />);
  fetch.mockRejectedValueOnce(new Error("offline"));
  google();
  await screen.findByText(/Check your connection/);
  respond({ message: "internal details" }, 503);
  google();
  await screen.findByText(/temporarily unavailable/);
  expect(screen.queryByText(/internal details/)).toBeNull();
});

test("public catalog searches without signing in and never enables checkout", async () => {
  render(<App startPath="/" />);
  respond({ products: [{ _id: "lot", businessName: "Test farm", commodity: "potato",
    grade: "A", mandi: "Patna", availableKg: 100, minKg: 50, price: 15, unit: "kg",
    freight: 50, destination: "Gaya", updatedAt: new Date().toISOString() }] });
  click("Browse commodities");
  await screen.findByText(/Test farm/);
  expect(screen.queryByText("Place order")).toBeNull();
  type("Commodity", "potato");
  respond({ products: [] });
  click("Search listings");
  await screen.findByText(/0 available lots/);
  expect(fetch.mock.calls[1][0]).toContain("commodity=potato");
  respond({ records: [], available: false });
  fireEvent.click(screen.getByRole("link", { name: "Market prices" }));
  await screen.findByText(/Government data is unavailable/);
});

test("a buyer sees both application forms and no seller, admin or driver tools", async () => {
  const buyer = { ...profile, seller: null, transporter: null, capabilities: {
    ...profile.capabilities, selling: { status: "not_applied" }, transport: { status: "not_applied" }
  } };
  respond(session);
  respond(buyer);
  render(<App />);
  google();
  await screen.findByText("Signed in successfully.");
  for (const name of ["Admin", "Inventory", "Deliveries", "Bids"]) {
    expect(screen.queryByRole("button", { name })).toBeNull();
  }
  click("Applications");
  expect(screen.getByLabelText("Vehicle type")).toBeTruthy();
  const posts = () => fetch.mock.calls.filter(([, options]) => options.method === "POST");
  click("Apply as seller");
  expect(posts()).toHaveLength(1);
  type("Business name", "Farm");
  type("Business address", "Market yard");
  type("Mandi location", "Gaya");
  type("Trade licence or verification reference", "Reference");
  fireEvent.change(screen.getAllByLabelText("Contact number")[0], { target: { value: "9876543210" } });
  respond({ status: "pending" }, 201);
  respond({ ...buyer, seller: { businessName: "Farm", status: "pending" } });
  click("Apply as seller");
  await screen.findByText(/Farm · pending/);
  expect(JSON.parse(posts()[1][1].body).status).toBeUndefined();
});

test("a restored session sends cookies and the custom header without storing a JWT", async () => {
  sessionStorage.setItem("signedIn", "yes");
  respond(session);
  respond(profile);
  render(<App />);
  await screen.findByText("Approved");
  const [url, options] = fetch.mock.calls[0];
  expect(url).toMatch(/auth\/session$/);
  expect(options.credentials).toBe("include");
  expect(options.headers["X-Mandi-Session"]).toBe("1");
  expect(sessionStorage.getItem("signedIn")).toBe("yes");
  expect(screen.queryByText("Signed in successfully.")).toBeNull();
  click("Sign out");
});

test("assistant fills a draft without publishing it or changing inventory", async () => {
  respond(session);
  respond(profile);
  render(<App />);
  google();
  await screen.findByText("Approved");
  click("AI Assistant");
  type("Your procurement request", "100 quintal aloo in Patna");
  respond({ mode: "local", fields: { commodity: "Potato", amount: 100, unit: "quintal", destination: "Patna" },
    missing: [], lots: [], planning: { kg: 10000, destination: "Patna", stock: 0, plans: [],
      reason: "Only 0 kg meets these filters.", references: {}, today: "2026-12-26" } });
  click("Send");
  await screen.findByRole("button", { name: "Draft purchase requirement" });
  expect(screen.getByText(/Only 0 kg meets these filters/)).toBeTruthy();
  expect(screen.queryByText("Review checkout")).toBeNull();
  respond({ requirements: [], bids: [] });
  click("Draft purchase requirement");
  await screen.findByText("Publish request");
  expect(screen.getByLabelText("Commodity").value).toBe("Potato");
  expect(screen.getByLabelText("Quantity").value).toBe("100");
  expect(fetch.mock.calls.filter(([, options]) => options.method === "POST")).toHaveLength(2);
});

test("assistant completes only the missing location locally and shows a plan without ordering", async () => {
  respond(session);
  respond(profile);
  render(<App />);
  google();
  await screen.findByText("Approved");
  click("AI Assistant");
  const question = "मुझे ३ क्विंटल आलू चाहिए।";
  const fields = { commodity: "Potato", amount: 3, unit: "quintal" };
  type("Your procurement request", question);
  fireEvent.click(screen.getByLabelText(/Use Gemini/));
  respond({ mode: "local", fallback: "timeout", fields, missing: ["destination"], lots: [], planning: null });
  click("Send");
  const complete = await screen.findByRole("button", { name: "Complete request" });
  expect(complete.form.querySelectorAll("input,select")).toHaveLength(1);
  expect(screen.getByText(/language service timed out/i)).toBeTruthy();
  type("Delivery city or district", "Patna");
  const request = { ...fields, destination: "Patna" };
  const line = { productId: "lot", supplier: "Test farm", mandi: "Gaya", variety: "Local", grade: "A",
    kg: 300, deliveryDays: 2, price: 1200, unit: "quintal", goods: 3600, freight: 250 };
  respond({ mode: "manual", fields: request, missing: [], lots: [], planning: {
    kg: 300, destination: "Patna", stock: 500, today: "2026-12-26", reason: "Full quantity within the delivery window.",
    plans: [{ lines: [line], goods: 3600, freight: 250, total: 3850 }],
    references: { lot: { modal: 1100, market: "Gaya", district: "Gaya", state: "Bihar",
      source: "AGMARKNET", date: "2026-12-24", stale: true } }
  } });
  fireEvent.click(complete);
  await screen.findByRole("button", { name: "Review checkout" });
  expect(screen.getByRole("heading", { name: "Test farm" })).toBeTruthy();
  expect(screen.getByText("₹1,200.00/quintal")).toBeTruthy();
  expect(screen.getByText(/Government mandi reference · ₹1,100.00\/quintal/)).toBeTruthy();
  expect(screen.getByText(/AGMARKNET/).textContent).toContain("Earlier or cached report");
  expect(screen.getAllByText("₹3,850.00")).toHaveLength(2);
  const requests = fetch.mock.calls.filter(([url]) => url.endsWith("insights/assistant"));
  expect(requests.map(([, options]) => JSON.parse(options.body))).toEqual([{ question, useGemini: true }, { fields: request }]);
  expect(fetch.mock.calls.some(([url]) => url.endsWith("/orders"))).toBe(false);
  type("Your procurement request", "10 kg of rice");
  expect(screen.getByRole("button", { name: "Review checkout" })).toBeTruthy();
  expect(screen.getAllByText("₹3,850.00")).toHaveLength(2);
});

test("assistant conversation survives workspace navigation", async () => {
  respond(session);
  respond(profile);
  render(<App />);
  google();
  await screen.findByText("Approved");
  click("AI Assistant");
  type("Your procurement request", "Find potatoes for Patna");
  respond({ mode: "local", fields: { commodity: "Potato", destination: "Patna" }, missing: ["amount", "unit"], planning: null, warnings: [] });
  click("Send");
  await screen.findByRole("button", { name: "Complete request" });
  click("Overview");
  click("AI Assistant");
  expect(screen.getByText("Find potatoes for Patna")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Complete request" })).toBeTruthy();
});

test("manual procurement asks for a unit and sends only the buyer's fields", async () => {
  respond(session);
  respond(profile);
  render(<App />);
  google();
  await screen.findByText("Approved");
  click("AI Assistant");
  click("Enter details manually");
  expect(screen.getByLabelText("Unit").value).toBe("");
  type("Commodity", "Maize");
  type("Quantity", "50");
  type("Unit", "tonne");
  type("Delivery city or district", "Gaya");
  type("Budget (₹)", "500000");
  const fields = { commodity: "Maize", amount: 50, unit: "tonne", destination: "Gaya", budget: 500000 };
  respond({ mode: "manual", fields, missing: [], warnings: ["No deadline specified."],
    planning: { kg: 50000, destination: "Gaya", plans: [], stock: 100, reason: "Only 100 kg meets these filters." } });
  click("Compare suppliers");
  await screen.findByText("No deadline specified.");
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toEqual({ fields });
  expect(screen.queryByText("Review checkout")).toBeNull();
});

test("signed-out visitors to a dashboard URL are sent to sign in", async () => {
  history.replaceState(null, "", "/dashboard/buyer");
  render(<App startPath="/dashboard/buyer" />);
  await screen.findByText("Welcome back");
  expect(location.pathname).toBe("/login");
  expect(fetch).not.toHaveBeenCalled();
});

const lot = (id, availableKg, price) => ({ _id: id, businessName: "Farm " + id, commodity: "onion", grade: "A",
  mandi: "Nashik", availableKg, minKg: 100, price, unit: "kg", freight: 500, destination: "Pune",
  updatedAt: new Date().toISOString() });

test("quantity and price filters narrow public results without another request", async () => {
  respond({ products: [lot("small", 500, 20), lot("large", 5000, 24), lot("dear", 9000, 40)] });
  render(<App startPath="/suppliers" />);
  await screen.findByText(/3 available lots/);
  type("Quantity needed", "2");
  fireEvent.change(screen.getByLabelText("Quantity unit"), { target: { value: "tonne" } });
  type("Max price (₹/kg)", "30");
  click("Search listings");
  await screen.findByText(/1 available lots/);
  expect(screen.getByText(/Farm large/)).toBeTruthy();
  expect(screen.queryByText(/Farm small/)).toBeNull();
  click("Clear");
  await screen.findByText(/3 available lots/);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("sidebar mandi filter submits with the commodity search", async () => {
  respond({ products: [lot("first", 500, 20)] });
  render(<App startPath="/suppliers" />);
  await screen.findByText(/1 available lots/);
  type("Mandi location", "Nashik");
  respond({ products: [lot("first", 500, 20)] });
  click("Apply filters");
  await waitFor(() => expect(fetch.mock.calls).toHaveLength(2));
  expect(fetch.mock.calls[1][0]).toContain("products?mandi=Nashik");
});

test("marketplace sorts fetched lots without changing API requests", async () => {
  respond({ products: [
    { ...lot("older", 500, 18), updatedAt: "2026-12-20T08:00:00Z" },
    { ...lot("newer", 500, 30), updatedAt: "2026-12-25T08:00:00Z" }
  ] });
  render(<App startPath="/suppliers" />);
  await screen.findByText(/2 available lots/);
  const order = () => [...document.querySelectorAll(".marketplace-lot .listing-seller")].map(item => item.textContent);
  expect(order()[0]).toContain("Farm older");
  fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "recent" } });
  expect(order()[0]).toContain("Farm newer");
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("the homepage footer credits MandiSetu in 2026", () => {
  render(<App startPath="/" />);
  expect(screen.getByText("© 2026 MandiSetu AI. All rights reserved.")).toBeTruthy();
});

test("Marketplace checks the minimum and carries the selected quantity into Planner", async () => {
  const item = { ...lot("farm", 500, 1024.09), unit: "quintal", freight: 0, deliveryDays: 2 };
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, sellerProfile("not_applied")],
    "GET products?": [200, { products: [item] }], "GET orders": [200, { orders: [] }] });
  render(<App />);
  await screen.findByRole("button", { name: "Marketplace" });
  click("Marketplace");
  await screen.findByText("Place order");
  type("Quantity needed", "0.5");
  click("Search listings");
  expect(screen.queryByText("Place order")).toBeNull();
  type("Quantity needed", "1.5");
  click("Search listings");
  fireEvent.click(screen.getByText("Place order"));
  await screen.findByText("₹1,536.14");
  expect(screen.getByLabelText("Quantity").value).toBe("1.5");
  click("Compare in Planner");
  expect(screen.getByLabelText("Commodity").value).toBe("onion");
  expect(screen.getByLabelText("Quantity").value).toBe("1.5");
  expect(screen.getByLabelText("Unit").value).toBe("quintal");
  expect(screen.getByLabelText("Delivery city or district").value).toBe("Pune");
  expect(screen.getByLabelText("Maximum delivery days").value).toBe("2");
});

test("checkout keeps the reservation confirmation when the last stock leaves the catalog", async () => {
  const item = lot("last", 100, 20);
  const delivery = { phone: "9876543210", address: "Market gate" };
  const catalog = { products: [item] };
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, sellerProfile("not_applied")],
    "GET products?": [200, catalog], "GET orders": [200, { orders: [], delivery }], "POST orders": [201, {}] });
  render(<App />);
  await screen.findByRole("button", { name: "Marketplace" });
  click("Marketplace");
  fireEvent.click(await screen.findByText("Place order"));
  await screen.findByText("Confirm order");
  catalog.products = [];
  click("Confirm order");
  await screen.findByText("No lots are listed right now");
  expect(screen.getByText(/Stock reserved/)).toBeTruthy();
  const [, options] = requested("orders").find(([, o]) => o.method === "POST");
  expect(JSON.parse(options.body)).toEqual({ ...delivery, destination: "Pune", lines: [
    { productId: item._id, kg: 100, price: 20, unit: "kg", freight: 500, version: item.updatedAt }
  ] });
});

test("each state offers vegetable searches for its capital", () => {
  const search = vi.fn();
  render(<CapitalMandis onSearch={search} />);
  const picker = screen.getByLabelText("Browse mandis by state capital");
  const states = Array.from(picker.options).slice(1);
  expect(new Set(states.map(option => option.value)).size).toBe(28);
  for (const option of states) {
    fireEvent.change(picker, { target: { value: option.value } });
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(4);
    fireEvent.click(buttons[0]);
    expect(search).toHaveBeenLastCalledWith(option.text.split(" — ")[1], buttons[0].textContent);
  }
});

test("empty marketplace offers a requirement and a clearly labelled demo preview", async () => {
  respond(session);
  respond(profile);
  render(<App />);
  google();
  await screen.findByText("Signed in successfully.");
  respond({ products: [] });
  click("Marketplace");
  await screen.findByText("No lots are listed right now");
  click("Preview listing layout");
  expect(screen.getByText("Demo preview — not real listings.")).toBeTruthy();
  expect(screen.getAllByText("DEMO")).toHaveLength(3);
  expect(screen.queryByText("Place order")).toBeNull();
  click("Close preview");
  respond({ requirements: [], bids: [] });
  click("Post a purchase requirement");
  await screen.findByText("Publish request");
});

test("commodity names map to the right representative photo", () => {
  expect(commodityPhoto("Aloo (Jyoti)").label).toBe("Potato");
  expect(commodityPhoto("red onion").label).toBe("Onion");
  expect(commodityPhoto("Tur dal").label).toBe("Pulses");
  expect(commodityPhoto("Patta gobhi").label).toBe("Cabbage");
  expect(commodityPhoto("Phool gobhi").label).toBe("Cauliflower");
  expect(commodityPhoto("Turmeric").label).toBe("Vegetables");
  expect(commodityPhoto("Dhaniya").label).toBe("Vegetables");
  expect(commodityPhoto("Wheat atta").label).toBe("Wheat");
});

test("listings use the seller photo, or a labelled representative photo when missing or broken", async () => {
  respond({ products: [lot("plain", 500, 20), { ...lot("photo", 500, 21), image: "https://example.org/onion.jpg" }] });
  render(<App startPath="/suppliers" />);
  await screen.findByText(/2 available lots/);
  expect(screen.getAllByText("Representative photo")).toHaveLength(1);
  const sellerPhoto = screen.getByAltText("onion lot listed by Farm photo");
  expect(sellerPhoto.getAttribute("src")).toBe("https://example.org/onion.jpg");
  fireEvent.error(sellerPhoto);
  expect(screen.getAllByText("Representative photo")).toHaveLength(2);
});

test("a homepage commodity card opens a filtered marketplace search", async () => {
  history.replaceState(null, "", "/");
  render(<App startPath="/" />);
  respond({ products: [] });
  fireEvent.click(screen.getByRole("button", { name: "Browse potato listings" }));
  await screen.findByText(/0 available lots/);
  expect(location.search).toBe("?commodity=potato");
  expect(screen.getByLabelText("Commodity").value).toBe("potato");
  expect(fetch.mock.calls[0][0]).toContain("commodity=potato");
});

test("photo credits list every bundled photo with its license", () => {
  history.replaceState(null, "", "/credits");
  render(<App startPath="/credits" />);
  for (const { credit } of Object.values(commodityPhotos)) {
    expect(screen.getByRole("link", { name: credit[0] })).toBeTruthy();
  }
});

// Seller workspace: answers each API path, so extra dashboard requests never shift the queue.
const seller = { businessName: "Gaya Agro", mandiLocation: "Gaya", status: "approved" };
const sellerProfile = status => ({ ...profile, seller: { ...seller, status },
  capabilities: { ...profile.capabilities, selling: { status } } });
function routes(table) {
  fetch.mockImplementation(async (url, options) => {
    const [status, data] = table[`${options.method} ${url.split("/api/")[1]}`] || [404, {}];
    return { ok: status < 400, status, json: async () => ({ success: status < 400, ...data }) };
  });
  sessionStorage.setItem("signedIn", "yes");
}
const requested = path => fetch.mock.calls.filter(([url]) => url.endsWith("/api/" + path));
const stat = label => screen.getAllByText(label).map(node => node.closest(".stat-card")).find(Boolean)
  .querySelector("strong").textContent;

test("a new seller can apply from the seller workspace without publishing access", async () => {
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, { ...sellerProfile("not_applied"), seller: null }] });
  render(<App />);
  await screen.findByRole("button", { name: "Seller Dashboard" });
  click("Seller Dashboard");
  expect(screen.getByRole("heading", { name: "Become a seller", level: 1 })).toBeTruthy();
  expect(screen.getByLabelText("Mandi location")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Apply as seller" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Add Product" })).toBeNull();
  expect(requested("products/mine")).toHaveLength(0);
});

test("rejected and suspended sellers cannot publish", async () => {
  for (const status of ["rejected", "suspended"]) {
    routes({ "GET auth/session": [200, session], "GET profiles/me": [200, sellerProfile(status)] });
    const page = render(<App />);
    await screen.findByRole("button", { name: "Seller Dashboard" });
    click("Seller Dashboard");
    expect(screen.getByText(status === "rejected" ? "Your seller application was not approved" : "Selling is suspended on this account")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add Product" })).toBeNull();
    expect(requested("products/mine")).toHaveLength(0);
    page.unmount();
    sessionStorage.setItem("signedIn", "yes");
  }
});

test("a pending seller sees their review status and cannot reach product publishing", async () => {
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, sellerProfile("pending")] });
  render(<App />);
  await screen.findByRole("button", { name: "Seller Dashboard" });
  click("Seller Dashboard");
  expect(screen.getByText("Your seller application is under review")).toBeTruthy();
  expect(screen.getByText("Gaya Agro")).toBeTruthy();
  for (const name of ["Add Product", "Add product", "Inventory", "Sales", "Bids"]) {
    expect(screen.queryByRole("button", { name })).toBeNull();
  }
  expect(requested("products/mine")).toHaveLength(0);
  expect(location.pathname).toBe("/dashboard/buyer");
});

test("inventory groups lots, filters them, and keeps real edit and visibility actions", async () => {
  const products = [
    { _id: "potato", commodity: "potato", variety: "Jyoti", grade: "A", mandi: "Gaya", price: 1200, unit: "quintal", minKg: 200, availableKg: 300, reservedKg: 100, incomingKg: 0, active: true },
    { _id: "onion", commodity: "onion", variety: "Nasik", grade: "B", mandi: "Gaya", price: 25, unit: "kg", minKg: 100, availableKg: 0, reservedKg: 0, incomingKg: 0, active: false }
  ];
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, sellerProfile("approved")],
    "GET products/mine": [200, { products, movements: [] }], "GET orders/sales": [200, { orders: [] }] });
  render(<App />);
  await screen.findByRole("button", { name: "Inventory" });
  click("Inventory");
  await screen.findByRole("heading", { name: /potato 1 lot/ });
  expect(stat("Total stock")).toBe("400 kg");
  expect(stat("Reserved stock")).toBe("100 kg");
  expect(stat("Low-stock lots")).toBe("1");
  expect(screen.getByRole("heading", { name: /onion 1 lot/ })).toBeTruthy();
  expect(screen.getAllByText("Representative photo").length).toBeGreaterThanOrEqual(2);
  fireEvent.change(screen.getByLabelText("Search products"), { target: { value: "Jyoti" } });
  expect(screen.queryByRole("heading", { name: /onion 1 lot/ })).toBeNull();
  fireEvent.change(screen.getByLabelText("Search products"), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("Filter products"), { target: { value: "hidden" } });
  expect(screen.getByRole("heading", { name: /onion 1 lot/ })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: /potato 1 lot/ })).toBeNull();
  expect(screen.getByText("Edit listing")).toBeTruthy();
});

test("an approved seller sees real stock, incoming orders and low-stock alerts", async () => {
  const products = [
    { _id: "p1", commodity: "Potato", variety: "Jyoti", grade: "A", price: 1200, unit: "quintal", minKg: 500, availableKg: 800, reservedKg: 200, active: true },
    { _id: "p2", commodity: "Onion", variety: "Nasik", grade: "B", price: 25, unit: "kg", minKg: 500, availableKg: 3000, reservedKg: 0, active: true },
    { _id: "p3", commodity: "Wheat", variety: "Lok-1", grade: "FAQ", price: 2400, unit: "quintal", minKg: 100, availableKg: 50, reservedKg: 0, active: false },
    { _id: "p4", commodity: "Rice", grade: "A", price: 30, unit: "kg", minKg: 100, availableKg: 0, reservedKg: 0, active: true }
  ];
  const orders = [
    { _id: "order00000000abc123", status: "reserved", commodity: "Potato", kg: 200, destination: "Patna", goods: 2400, updatedAt: "2026-12-20T10:00:00.000Z" },
    { _id: "order00000000def456", status: "delivered", commodity: "Onion", kg: 500, destination: "Ranchi", goods: 12500 }
  ];
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, sellerProfile("approved")],
    "GET products/mine": [200, { products, movements: [] }], "GET orders/sales": [200, { orders }] });
  render(<App />);
  await screen.findByText("#abc123");
  expect(stat("Active listings")).toBe("2");
  expect(stat("Available stock")).toBe("3.85 t");
  expect(screen.getByText("2 hidden or below minimum")).toBeTruthy();
  expect(stat("Reserved stock")).toBe("200 kg");
  expect(stat("Pending orders")).toBe("1");
  expect(screen.getByText("Recent activity")).toBeTruthy();
  expect(screen.getByText("Potato order · reserved · 200 kg")).toBeTruthy();
  expect(screen.queryByText("#def456")).toBeNull();
  expect(screen.getByText("Low stock")).toBeTruthy();
  expect(screen.getByText("Hidden")).toBeTruthy();
  expect(location.pathname).toBe("/dashboard/seller");
});

async function openAddProduct(answer) {
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, sellerProfile("approved")],
    "GET products/mine": [200, { products: [], movements: [] }], "GET orders/sales": [200, { orders: [] }],
    "POST products": answer });
  render(<App />);
  await screen.findByRole("button", { name: "Add Product" });
  click("Add Product");
  for (const [label, value] of [["Commodity", "Potato"], ["Variety", "Jyoti"], ["Grade", "A"],
    ["Quantity available", "10"], ["Minimum order quantity", "2"], ["Asking price (₹)", "1200"],
    ["Delivery city or district", "Patna"], ["Freight estimate (₹ per order)", "0"], ["Delivery time (days)", "3"]]) type(label, value);
}

test("add product validates quantities and photo links, then posts kilograms to the existing API", async () => {
  await openAddProduct([201, { product: { _id: "new", commodity: "Potato", variety: "Jyoti", grade: "A",
    price: 1200, unit: "quintal", minKg: 200, availableKg: 1000, reservedKg: 0, active: true } }]);
  expect(screen.getByText("Gaya")).toBeTruthy();
  type("Minimum order quantity", "20");
  type("Product photo link (HTTPS, optional)", "http://example.org/potato.jpg");
  click("Publish listing");
  expect(screen.getByText("The minimum order can’t be more than the quantity you’re listing.")).toBeTruthy();
  expect(screen.getByText("Use a full https:// link, or leave it empty.")).toBeTruthy();
  expect(document.activeElement.name).toBe("minQty");
  fireEvent.change(screen.getByLabelText("Minimum order unit"), { target: { value: "kg" } });
  type("Minimum order quantity", "0.5");
  expect(screen.getByText("The minimum order must come to a whole number of kilograms.")).toBeTruthy();
  type("Minimum order quantity", "200");
  type("Product photo link (HTTPS, optional)", "https://example.org/potato.jpg");
  expect(requested("products").filter(([, options]) => options.method === "POST")).toHaveLength(0);
  click("Publish listing");
  await screen.findByText("Listing published");
  expect(screen.getByRole("button", { name: "View your products" })).toBeTruthy();
  const [, options] = requested("products").find(([, o]) => o.method === "POST");
  expect(JSON.parse(options.body)).toEqual({ commodity: "Potato", variety: "Jyoti", grade: "A", price: 1200,
    unit: "quintal", minKg: 200, openingKg: 1000, destination: "Patna", freight: 0, deliveryDays: 3,
    image: "https://example.org/potato.jpg" });
});

test("add product explains a backend approval refusal", async () => {
  await openAddProduct([403, { message: "Approved seller account required" }]);
  click("Publish listing");
  expect((await screen.findByRole("alert")).textContent).toBe("Your seller account is not approved for publishing listings.");
  expect(screen.queryByText("Listing published")).toBeNull();
});

const vehicle = { vehicleNumber: "BR01AB1234", vehicleType: "Mini truck", capacityKg: 2000,
  serviceArea: "Gaya, Patna", contactPhone: "9876543210", status: "approved" };
const transportProfile = status => ({ ...profile, seller: null, transporter: { ...vehicle, status },
  capabilities: { ...profile.capabilities, selling: { status: "not_applied" }, transport: { status } } });
const transportRoutes = (status, loads = { available: [], assigned: [] }) => routes({
  "GET auth/session": [200, session], "GET profiles/me": [200, transportProfile(status)],
  "GET shipments/deliveries": [200, loads]
});

const shipment = { _id: "job000001", orderId: "order000001", buyerId: session.user.id,
  mandi: "Gaya", destination: "Patna", commodity: "Potato", kg: 300, status: "requested",
  goods: 3600, originalFreight: 250, total: 3850, quotes: [] };

test("buyer compares the estimate and revised totals, then accepts only the chosen quote ID", async () => {
  const quotes = [
    { _id: "first", amount: 225, hours: 5, vehicleType: "Truck", total: 3825 },
    { _id: "second", amount: 210.35, hours: 6, vehicleType: "Van", total: 3810.35 }
  ];
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, transportProfile("not_applied")],
    "GET orders": [200, { orders: [] }], "GET orders/requirements": [200, { requirements: [] }],
    "GET shipments": [200, { shipments: [{ ...shipment, quotes }] }], "PATCH shipments/job000001": [200, {}] });
  render(<App />);
  await screen.findByText("Delivery status");
  fireEvent.click(screen.getAllByRole("button", { name: "Logistics" })[0]);
  const card = await screen.findByRole("article");
  for (const price of ["₹250.00", "₹3,825.00", "₹3,810.35"]) expect(card.textContent).toContain(price);
  click("Accept freight at ₹210.35");
  await waitFor(() => expect(requested("shipments/job000001")).toHaveLength(1));
  const [, options] = requested("shipments/job000001")[0];
  expect(options.method).toBe("PATCH");
  expect(JSON.parse(options.body)).toEqual({ status: "assigned", quoteId: "second" });
});

test("buyer overview keeps completed delivery details and excludes seller-side loads", async () => {
  const shipments = [
    { ...shipment, status: "delivered", vehicleNumber: vehicle.vehicleNumber, price: 210.35, total: 3810.35 },
    { ...shipment, _id: "other", buyerId: "another", sellerId: session.user.id, destination: "Ranchi" }
  ];
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, sellerProfile("approved")],
    "GET products/mine": [200, { products: [], movements: [] }], "GET orders/sales": [200, { orders: [] }],
    "GET orders": [200, { orders: [] }], "GET orders/requirements": [200, { requirements: [] }],
    "GET shipments": [200, { shipments }] });
  render(<App />);
  await screen.findByRole("button", { name: "Overview" });
  click("Overview");
  const delivery = (await screen.findByText(/BR01AB1234/)).closest("li");
  expect(delivery.textContent).toContain("₹210.35");
  expect(delivery.textContent).toMatch(/delivered/i);
  expect(stat("Active shipments")).toBe("0");
  expect(screen.queryByText(/Ranchi/)).toBeNull();
});

test("a transporter sees their submitted amount and hours without a second quote form", async () => {
  transportRoutes("approved", { available: [{ _id: "job000001", mandi: "Gaya", destination: "Patna",
    commodity: "Potato", kg: 300, mine: 210.35, mineHours: 6 }], assigned: [] });
  render(<App />);
  await screen.findByRole("button", { name: "Deliveries" });
  click("Deliveries");
  const card = await screen.findByRole("article");
  expect(card.textContent).toContain("₹210.35");
  expect(card.textContent).toMatch(/6 hours/i);
  expect(screen.queryByText("Submit quotation")).toBeNull();
});

test("transporter application and restricted states never request deliveries", async () => {
  for (const status of ["not_applied", "pending", "rejected", "suspended"]) {
    routes({ "GET auth/session": [200, session], "GET profiles/me": [200,
      status === "not_applied" ? { ...transportProfile(status), transporter: null } : transportProfile(status)] });
    const page = render(<App />);
    await screen.findByRole("button", { name: "Transporter Dashboard" });
    click("Transporter Dashboard");
    if (status === "not_applied") {
      expect(screen.getByRole("heading", { name: "Become a transporter", level: 1 })).toBeTruthy();
      expect(screen.getByLabelText("Vehicle registration")).toBeTruthy();
    } else {
      const title = { pending: "Application under review", rejected: "Transporter application not approved",
        suspended: "Transporter access suspended" }[status];
      expect(screen.getByRole("heading", { name: title })).toBeTruthy();
      expect(screen.getByText("BR01AB1234")).toBeTruthy();
    }
    expect(screen.queryByRole("button", { name: "Deliveries" })).toBeNull();
    expect(requested("shipments/deliveries")).toHaveLength(0);
    page.unmount();
    sessionStorage.setItem("signedIn", "yes");
  }
});

test("approved transporter sees backend jobs, activity and shipment status", async () => {
  transportRoutes("approved", { available: [
    { _id: "available001", mandi: "Gaya", destination: "Patna", commodity: "Potato", kg: 300, mine: 1400 },
    { _id: "available002", mandi: "Gaya", destination: "Ranchi", commodity: "Onion", kg: 200 }
  ], assigned: [
    { _id: "assigned001", status: "in_transit", commodity: "Potato", kg: 300, mandi: "Gaya", destination: "Patna",
      history: [{ status: "assigned", at: "2026-12-22T08:00:00Z" }, { status: "in_transit", at: "2026-12-23T08:00:00Z" }] },
    { _id: "assigned002", status: "delivered", commodity: "Onion", kg: 200, mandi: "Gaya", destination: "Ranchi", history: [] }
  ] });
  render(<App />);
  await screen.findByText("BR01AB1234");
  await waitFor(() => expect(stat("Available jobs")).toBe("2"));
  expect(location.pathname).toBe("/dashboard/transporter");
  expect(stat("Assigned shipments")).toBe("2");
  expect(stat("Active deliveries")).toBe("1");
  expect(stat("Completed deliveries")).toBe("1");
  expect(screen.getByText("Potato · in transit")).toBeTruthy();
  expect(screen.getByText("Your vehicle")).toBeTruthy();
  expect(requested("shipments/deliveries")).toHaveLength(1);
});

test("delivery management quotes jobs and updates assigned shipments via protected endpoints", async () => {
  const loads = { available: [{ _id: "job000001", mandi: "Gaya", destination: "Patna", commodity: "Potato", kg: 300 }],
    assigned: [{ _id: "load000001", orderId: "order00001", status: "assigned", mandi: "Gaya", destination: "Patna",
      commodity: "Onion", kg: 200, price: 1500, vehicleNumber: "BR01AB1234" }] };
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, transportProfile("approved")],
    "GET shipments/deliveries": [200, loads], "POST shipments/job000001/quotes": [201, {}],
    "PATCH shipments/load000001/progress": [200, {}] });
  render(<App />);
  await screen.findByRole("button", { name: "Deliveries" });
  click("Deliveries");
  await screen.findByText("Confirmed shipping charge: ₹1,500.00");
  expect(screen.getByText("Order #r00001")).toBeTruthy();
  type("Transporter quotation (₹)", "1400");
  type("Estimated delivery hours", "12");
  click("Submit quotation");
  await waitFor(() => expect(requested("shipments/job000001/quotes").length).toBe(1));
  expect(JSON.parse(requested("shipments/job000001/quotes")[0][1].body)).toEqual({ amount: 1400, hours: 12 });
  click("Mark picked up");
  await waitFor(() => expect(requested("shipments/load000001/progress").length).toBe(1));
  expect(JSON.parse(requested("shipments/load000001/progress")[0][1].body)).toEqual({ status: "picked_up" });
});

test("transporter dashboard retries failed delivery requests and shows empty states", async () => {
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, transportProfile("approved")],
    "GET shipments/deliveries": [503, {}] });
  render(<App />);
  expect(await screen.findByText("Couldn’t load jobs.")).toBeTruthy();
  expect(stat("Available jobs")).toBe("—");
  fetch.mockImplementation(async (url, options) => {
    const data = options.method === "GET" && url.endsWith("/api/shipments/deliveries") ? { available: [], assigned: [] } : {};
    return { ok: true, status: 200, json: async () => ({ success: true, ...data }) };
  });
  fireEvent.click(screen.getAllByRole("button", { name: "Retry" })[0]);
  await screen.findByText("No matching requests");
  expect(stat("Available jobs")).toBe("0");
  click("Manage deliveries");
  await screen.findByText("No matching delivery jobs");
  expect(screen.getByText("No active assignments")).toBeTruthy();
});

test("transporter delivery page shows backend permission failures and retry", async () => {
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, transportProfile("approved")],
    "GET shipments/deliveries": [403, { message: "Approved transporter account required" }] });
  render(<App />);
  await screen.findByRole("button", { name: "Deliveries" });
  click("Deliveries");
  expect((await screen.findByRole("alert")).textContent).toContain("Approved transporter account required");
  expect(screen.queryByRole("button", { name: "Submit quotation" })).toBeNull();
  expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
});

const adminData = {
  users: [
    { _id: session.user.id, name: "Admin test", email: "admin@example.org", isActive: true, isAdmin: true },
    { _id: "seller1", name: "Seller test", email: "seller@example.org", isActive: true, isAdmin: false },
    { _id: "driver1", name: "Driver test", email: "driver@example.org", isActive: false, isAdmin: false }
  ],
  sellers: [{ _id: "application1", userId: "seller1", businessName: "Sample Farm", mandiLocation: "Gaya",
    status: "pending", createdAt: "2026-12-20T08:00:00Z" }],
  transporters: [{ _id: "application2", userId: "driver1", vehicleNumber: "TEST123", serviceArea: "Patna",
    status: "approved", reviewedAt: "2026-12-21T08:00:00Z" }],
  listings: 3, visibleListings: 2, orders: [{ _id: "confirmed", count: 2, total: 1500 }],
  shipments: [{ _id: "in_transit", count: 1 }],
  activity: [{ _id: "order1", commodity: "Potato", kg: 300, status: "confirmed", updatedAt: "2026-12-22T08:00:00Z" }]
};
const adminProfile = { ...profile, capabilities: { ...profile.capabilities, admin: { enabled: true },
  selling: { status: "not_applied" }, transport: { status: "not_applied" } } };
const adminRoutes = (status = 200, data = adminData, pages = {}) => routes({ "GET auth/session": [200, session],
  "GET profiles/me": [200, adminProfile], "GET admin/overview": [status, data],
  "PATCH admin/applications/seller/application1": [200, { status: "approved" }],
  "PATCH admin/users/seller1": [200, {}], ...pages });

test("admin navigation and overview use backend aggregates only", async () => {
  adminRoutes();
  render(<App />);
  await screen.findByText("Sample Farm");
  expect(location.pathname).toBe("/dashboard/admin");
  expect(stat("Total users")).toBe("3");
  expect(stat("Pending sellers")).toBe("1");
  expect(stat("Active transporters")).toBe("0");
  expect(stat("Active listing records")).toBe("3");
  expect(stat("Total orders")).toBe("2");
  expect(stat("Total shipments")).toBe("1");
  expect(screen.getByText(/in transit/i)).toBeTruthy();
});

test("admin monitoring uses protected pages for listings, orders and shipments", async () => {
  const listing = { _id: "lot1", businessName: "Test farm", commodity: "Tomato", mandi: "Gaya",
    price: 1250, unit: "quintal", minKg: 100, availableKg: 40, visibility: "Below minimum" };
  const order = { _id: "order1", businessName: "Test farm", commodity: "Wheat", kg: 200,
    mandi: "Gaya", destination: "Patna", status: "dispatched", total: 4200, goods: 4000, freight: 200, shipmentId: "load1" };
  const load = { _id: "load1", orderId: order._id, commodity: "Wheat", kg: 200, mandi: "Gaya", destination: "Patna",
    driverId: "driver1", vehicleNumber: "TEST123", status: "in_transit", price: 200 };
  const page = { page: 1, pages: 1, total: 1 };
  adminRoutes(200, adminData, {
    "GET admin/products?page=1": [200, { page: 1, pages: 2, total: 2, products: [listing] }],
    "GET admin/products?page=2": [200, { page: 2, pages: 2, total: 2, products: [{ ...listing, _id: "lot2", commodity: "Rice" }] }],
    "GET admin/orders?page=1": [200, { ...page, orders: [order] }],
    "GET admin/shipments?page=1": [200, { ...page, shipments: [load] }]
  });
  render(<App />);
  await screen.findByText("Sample Farm");
  click("Admin Products");
  await screen.findByText(/Tomato/);
  expect(screen.getByText("Below minimum")).toBeTruthy();
  expect(screen.getByText(/₹1,250/)).toBeTruthy();
  click("Next");
  await screen.findByText(/Rice/);
  expect(screen.queryByText(/Tomato/)).toBeNull();
  click("Admin Orders");
  await screen.findByText(/₹4,200/);
  click("Admin Shipments");
  await screen.findByText(/TEST123/);
  expect(fetch.mock.calls.some(([url]) => /\/api\/(products|orders|shipments)\b/.test(url))).toBe(false);
});

test("empty admin shipment history contains no fabricated deliveries", async () => {
  adminRoutes(200, { ...adminData, shipments: [] }, {
    "GET admin/shipments?page=1": [200, { page: 1, pages: 0, total: 0, shipments: [] }]
  });
  render(<App />);
  await screen.findByText("Sample Farm");
  expect(stat("Total shipments")).toBe("0");
  click("Admin Shipments");
  await screen.findByText(/No shipments/i);
  expect(requested("admin/shipments?page=1").length).toBeGreaterThan(0);
  expect(screen.queryByText(/TEST123/)).toBeNull();
});

test("admin approvals require confirmation and use existing review endpoint", async () => {
  adminRoutes();
  render(<App />);
  await screen.findByText("Sample Farm");
  click("Admin Applications");
  await screen.findByRole("button", { name: "Approve" });
  expect(screen.getByRole("button", { name: "Reject" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Suspend" })).toBeNull();
  click("Approve");
  const dialog = screen.getByRole("alertdialog", { name: "Confirm change" });
  expect(dialog.open).toBe(true);
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(requested("admin/applications/seller/application1")).toHaveLength(0);
  click("Approve");
  expect(requested("admin/applications/seller/application1")).toHaveLength(0);
  click("Cancel");
  expect(requested("admin/applications/seller/application1")).toHaveLength(0);
  click("Approve");
  click("Confirm change");
  await waitFor(() => expect(requested("admin/applications/seller/application1")).toHaveLength(1));
  expect(JSON.parse(requested("admin/applications/seller/application1")[0][1].body))
    .toEqual({ status: "approved", expectedStatus: "pending" });
});

test("an admin cannot review their own seller application", async () => {
  adminRoutes(200, { ...adminData, sellers: [{ ...adminData.sellers[0], userId: session.user.id }] });
  render(<App />);
  await screen.findByText("Sample Farm");
  click("Admin Applications");
  await screen.findByLabelText("Application type");
  expect(screen.getByText("Sample Farm")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Approve|Reject|Suspend/ })).toBeNull();
});

test("admin can suspend an approved transporter and reconsider rejected or suspended applications", async () => {
  const applicant = adminData.sellers[0];
  adminRoutes(200, { ...adminData, users: adminData.users.map(user => ({ ...user, isActive: true })),
    sellers: [
      { ...applicant, status: "rejected" },
      { ...applicant, _id: "application3", userId: "driver1", status: "suspended", businessName: "Other Farm" }
    ] }, { "PATCH admin/applications/transporter/application2": [200, { status: "suspended" }] });
  render(<App />);
  await screen.findByText("Total shipments");
  click("Admin Applications");
  await screen.findByLabelText("Status");
  for (const status of ["rejected", "suspended"]) {
    type("Status", status);
    expect(screen.getByRole("button", { name: "Approve" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Reject|Suspend/ })).toBeNull();
  }
  type("Status", "approved");
  expect(screen.queryByRole("button", { name: /Approve|Reject/ })).toBeNull();
  click("Suspend");
  click("Confirm change");
  const path = "admin/applications/transporter/application2";
  await waitFor(() => expect(requested(path)).toHaveLength(1));
  expect(JSON.parse(requested(path)[0][1].body)).toEqual({ status: "suspended", expectedStatus: "approved" });
});

test("admin user directory filters accounts and confirms access changes without admin self-change", async () => {
  adminRoutes();
  render(<App />);
  await screen.findByText("Sample Farm");
  click("Admin Users");
  fireEvent.change(await screen.findByLabelText("Capability"), { target: { value: "seller" } });
  expect(screen.queryByText("Driver test")).toBeNull();
  type("Search users", "Seller");
  expect(screen.getByText("Seller test")).toBeTruthy();
  expect(screen.queryByText("Driver test")).toBeNull();
  click("Deactivate account");
  expect(requested("admin/users/seller1")).toHaveLength(0);
  click("Confirm change");
  await waitFor(() => expect(requested("admin/users/seller1")).toHaveLength(1));
  expect(JSON.parse(requested("admin/users/seller1")[0][1].body)).toEqual({ isActive: false });
});

test("non-admin accounts have no admin pages or admin requests", async () => {
  routes({ "GET auth/session": [200, session], "GET profiles/me": [200, { ...profile, seller: null,
    capabilities: { ...profile.capabilities, selling: { status: "not_applied" }, admin: { enabled: false } } }] });
  render(<App startPath="/dashboard/admin" />);
  await screen.findByRole("button", { name: "Overview" });
  expect(screen.queryByRole("button", { name: "Admin" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Admin overview" })).toBeNull();
  expect(requested("admin/overview")).toHaveLength(0);
});

test("admin loading, API failure and 403 permission response stay honest", async () => {
  let resolveOverview;
  fetch.mockImplementation(async (url) => {
    if (url.endsWith("admin/overview")) return new Promise(resolve => { resolveOverview = resolve; });
    return { ok: true, status: 200, json: async () => ({ success: true, ...(url.endsWith("profiles/me") ? adminProfile : session) }) };
  });
  sessionStorage.setItem("signedIn", "yes");
  render(<App />);
  await screen.findByText("Loading admin overview…");
  expect(screen.queryByText("Sample Farm")).toBeNull();
  resolveOverview({ ok: false, status: 403, json: async () => ({ success: false, message: "Admin access required" }) });
  expect(await screen.findByText("Admin access unavailable")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
});

test("admin overview 401 offers sign-in again without exposing records", async () => {
  adminRoutes(401, { message: "Session expired" });
  render(<App />);
  expect(await screen.findByText("Admin access unavailable")).toBeTruthy();
  expect(screen.queryByText("Sample Farm")).toBeNull();
  click("Sign in again");
  await screen.findByText("Welcome back");
  expect(location.pathname).toBe("/login");
  expect(sessionStorage.getItem("signedIn")).toBeNull();
});

test("onion and wheat use their JPGs at all sizes and other photos have responsive sources", () => {
  for (const [key, photo] of Object.entries(commodityPhotos)) {
    if (key === "onion" || key === "wheat") {
      expect(photo.src).toContain(`/${key}.jpg`);
      expect(photo.srcSet).toBeUndefined();
      continue;
    }
    expect(photo.srcSet).not.toMatch(/undefined/);
    expect(photo.srcSet).toMatch(/ 480w, .+ 960w$/);
  }
});
