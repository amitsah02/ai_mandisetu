import { test, beforeEach, after, mock } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../src/models/User.js";
import Seller from "../src/models/SellerProfile.js";
import Transporter from "../src/models/TransporterProfile.js";
import protect from "../src/middleware/authMiddleware.js";
import { requireAdmin, requireApprovedSeller, requireApprovedTransporter } from "../src/middleware/capabilityMiddleware.js";

process.env.JWT_SECRET = "isolated-test-only";
const email = "local@example.org";
const password = "test-password";
const hash = bcrypt.hashSync(password, 4);
let rows, claims, ip = 0, race, deliveries, mailReady;
mock.module("../src/services/recoveryMail.js", {
  exports: {
    recoveryConfigured: () => mailReady,
    sendRecovery: async (address, token) => { deliveries.push({ address, token }); }
  }
});
mock.module("../src/config/firebaseAdmin.js", {
  exports: { firebaseAdminAuth: {
    async verifyIdToken(token, checkRevoked) {
      assert.equal(checkRevoked, true);
      if (token === "expired") throw Object.assign(new Error(), { code: "auth/id-token-expired" });
      if (token !== "valid") throw Object.assign(new Error(), { code: "auth/id-token-revoked" });
      return claims;
    }
  } }
});
const { default: routes } = await import("../src/routes/authRoutes.js");
const matches = (row, filter) => Object.entries(filter).every(([key, value]) =>
  value?.$gt !== undefined ? row[key] > value.$gt : value === null ? row[key] == null : row[key] === value);
function query(row) {
  const result = row && { ...row };
  return Object.assign(Promise.resolve(result), { select: () => result });
}
User.findOne = filter => query(rows.find(row => matches(row, filter)));
User.findById = id => query(rows.find(row => row._id === id));
User.create = async fields => {
  const row = { _id: "new", isActive: true, ...fields };
  rows.push(row);
  return row;
};
User.findOneAndUpdate = async (filter, update, options) => {
  race?.();
  assert.equal(options.returnDocument, "after");
  if (update.$set.firebaseUid) assert.deepEqual(update, { $set: { firebaseUid: "uid" } });
  const row = rows.find(item => matches(item, filter));
  if (!row) return null;
  for (const key of Object.keys(update.$unset || {})) delete row[key];
  for (const [key, n] of Object.entries(update.$inc || {})) row[key] = (row[key] ?? 0) + n;
  Object.assign(row, update.$set);
  return { ...row };
};
Seller.findOne = Transporter.findOne = async filter =>
  matches({ userId: "original", status: "approved" }, filter) ? { status: "approved" } : null;

const app = express();
app.use(express.json());
// Only the test server trusts a synthetic client address per test.
app.set("trust proxy", 1);
app.use("/api/auth", routes);
app.use("/api/profiles", (await import("../src/routes/profileRoutes.js")).default);
app.get("/permissions", protect, requireApprovedSeller, requireApprovedTransporter, requireAdmin,
  (req, res) => res.json({ ok: true }));
const server = app.listen(0, "127.0.0.1");
await new Promise(resolve => server.once("listening", resolve));
after(() => server.close());
beforeEach(() => {
  ip++;
  race = undefined;
  deliveries = [];
  mailReady = true;
  rows = [{ _id: "original", email, password: hash, authProvider: "local", isActive: true, isAdmin: true }];
  claims = { auth_time: Math.floor(Date.now() / 1000), uid: "uid", email: " LOCAL@example.org ", email_verified: true,
    firebase: { sign_in_provider: "google.com" } };
});

const google = "/api/auth/google";
const link = google + "/link";
const credentials = { firebaseToken: "valid", password };
async function request(path, status, body, token) {
  const response = await fetch("http://127.0.0.1:" + server.address().port + path, {
    method: body ? "POST" : "GET",
    headers: { "X-Forwarded-For": "192.0.2." + ip, "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
    body: JSON.stringify(body),

  });
  const data = await response.json();
  assert.equal(response.status, status, data.message);
  if (path === "/api/profiles/me") assert.equal(response.headers.get("cache-control"), "no-store");
  if (status >= 400) assert.equal(data.token, undefined);
  return data;
}

test("new Google identity and repeat login share a single user", async () => {
  rows = [];
  for (let i = 0; i < 2; i++) {
    const data = await request(google, 200, { firebaseToken: "valid" });
    assert.equal(data.user.id, "new");
  }
  assert.equal(rows.length, 1);
  assert.equal(rows[0].firebaseUid, "uid");
  await request("/api/auth/login", 401, { email, password });
});

test("link once, preserve password, ID and approved capabilities across both logins", async () => {
  const original = { ...rows[0] };
  assert.equal((await request(google, 409, { firebaseToken: "valid" })).code, "ACCOUNT_LINK_REQUIRED");
  assert.deepEqual(rows, [original]);
  for (const data of [
    await request(link, 200, credentials),
    await request(google, 200, { firebaseToken: "valid" }),
    await request("/api/auth/login", 200, { email, password })
  ]) {
    assert.equal(jwt.verify(data.token, process.env.JWT_SECRET).userId, "original");
    assert.equal(data.user.password, undefined);
    await request("/permissions", 200, undefined, data.token);
  }
  assert.deepEqual(rows, [{ ...original, firebaseUid: "uid" }]);
  rows[0].isAdmin = false;
  const data = await request(google, 200, credentials);
  await request("/permissions", 403, undefined, data.token);
});

test("wrong password cannot link", async () => {
  await request(link, 401, { ...credentials, password: "wrong" });
  assert.equal(rows[0].firebaseUid, undefined);
});

test("different UID or changed email cannot take over an identity", async () => {
  rows[0].firebaseUid = "other";
  await request(google, 409, credentials);
  await request(link, 409, credentials);
  claims.uid = "other";
  claims.email = "different@example.org";
  await request(google, 409, credentials);
  await request(link, 409, credentials);
});

test("UID and verified email on different users allow only independent password login", async () => {
  rows.push({ _id: "separate", email: "old@example.org", firebaseUid: "uid",
    authProvider: "google", isActive: true });
  const before = structuredClone(rows);
  for (const path of [google, link]) {
    const result = await request(path, 409, credentials);
    assert.equal(result.code, "GOOGLE_CONFLICT");
    assert.equal(result.user, undefined);
    assert.ok(!result.message.includes("old@example.org"));
  }
  const login = await request("/api/auth/login", 200, { email, password });
  assert.equal(jwt.verify(login.token, process.env.JWT_SECRET).userId, "original");
  assert.deepEqual(rows, before);
});

test("inactive users cannot link or sign in", async () => {
  rows[0].isActive = false;
  await request(link, 403, credentials);
  rows[0].firebaseUid = "uid";
  await request(google, 403, credentials);
  await request("/api/auth/login", 403, { email, password });
});

test("missing JWT and invalid JWT are unauthorized", async () => {
  await request("/permissions", 401);
  await request("/api/auth/profile", 401, undefined, "bad");
});

test("sessions require an unexpired HS256 token with an explicit expiry", async () => {
  const { token } = await request("/api/auth/login", 200, { email, password });
  const secret = process.env.JWT_SECRET;
  assert.ok(jwt.verify(token, secret, { algorithms: ["HS256"] }).exp > Date.now() / 1000);
  for (const options of [{ expiresIn: -1 }, {}, { expiresIn: 60, algorithm: "HS384" }]) {
    const invalid = jwt.sign({ userId: "original", version: 0 }, secret, options);
    await request("/api/auth/profile", 401, undefined, invalid);
  }
});

test("both routes require a verified Google token", async () => {
  for (const path of [google, link]) {
    await request(path, 401, { ...credentials, firebaseToken: "revoked" });
    claims.email_verified = false;
    await request(path, 403, credentials);
    claims.email_verified = true;
    claims.firebase.sign_in_provider = "password";
    await request(path, 403, credentials);
    claims.firebase.sign_in_provider = "google.com";
  }
});

test("concurrent changes and unique index violations fail closed", async () => {
  for (const change of [{ password: "changed" }, { isActive: false }, { firebaseUid: "other" }]) {
    const original = { ...rows[0] };
    race = () => Object.assign(rows[0], change);
    await request(link, 409, credentials);
    rows = [original];
  }
  race = () => { throw Object.assign(new Error(), { code: 11000 }); };
  await request(link, 409, credentials);
});

test("sixth link attempt is rate limited", async () => {
  for (let i = 0; i < 5; i++) await request(link, 400, {});
  await request(link, 429, {});
});

test("registration hashes passwords and supports local login before linking", async () => {
  rows = [];
  const body = { name: "Test", email, phone: "9876543210", password };
  await request("/api/auth/register", 201, body);
  assert.notEqual(rows[0].password, password);
  await request("/api/auth/register", 409, body);
  await request("/api/auth/login", 401, { email, password: "incorrect" });
  const data = await request("/api/auth/login", 200, { email, password });
  assert.equal(data.user.id, "new");
  await request(google, 409, credentials);
});

const forgot = "/api/auth/password/forgot";
const reset = "/api/auth/password/reset";
const googlePassword = "/api/auth/password/google";
const newPassword = "changed-password";

test("expired Firebase token is refused before account lookup", async () => {
  for (const path of [google, link]) {
    await request(path, 401, { ...credentials, firebaseToken: "expired" });
  }
  assert.equal(rows[0].firebaseUid, undefined);
});

test("capabilities reflect admin and approved profiles without exposing credentials", async () => {
  const { token } = await request(link, 200, credentials);
  const result = await request("/api/profiles/me", 200, undefined, token);
  assert.deepEqual(result.methods, { google: true, password: true });
  assert.deepEqual(result.capabilities, {
    buying: { enabled: true }, admin: { enabled: true },
    selling: { status: "approved" }, transport: { status: "approved" }
  });
  const data = await request("/api/auth/profile", 200, undefined, token);
  for (const key of ["password", "firebaseUid", "resetDigest", "isAdmin"]) assert.equal(data.user[key], undefined);
});

test("Google-only user sets a password on the same ID with fresh matching Google proof", async () => {
  rows = [];
  const initial = await request(google, 200, credentials);
  const body = { ...credentials, action: "set" };
  await request(googlePassword, 401, body);
  claims.auth_time -= 600;
  await request(googlePassword, 401, body, initial.token);
  claims.auth_time += 600;
  claims.uid = "other";
  await request(googlePassword, 409, body, initial.token);
  claims.uid = "uid";
  const updated = await request(googlePassword, 200, body, initial.token);
  assert.equal(updated.user.id, initial.user.id);
  await request("/api/auth/profile", 401, undefined, initial.token);
  await request(googlePassword, 409, body, updated.token);
  const login = await request("/api/auth/login", 200, { email, password });
  assert.equal(login.user.id, initial.user.id);
  assert.equal(rows[0].authProvider, "google");
  assert.equal(rows.length, 1);
  await request(googlePassword, 429, body, updated.token);
});

test("linked Google reauthentication can replace a forgotten password without email delivery", async () => {
  const initial = await request(link, 200, credentials);
  const replacement = await request(googlePassword, 200, { ...credentials, action: "replace", password: newPassword }, initial.token);
  assert.equal(replacement.user.id, initial.user.id);
  await request("/api/auth/login", 401, { email, password });
  await request("/api/auth/login", 200, { email, password: newPassword });
  assert.equal((await request(google, 200, credentials)).user.id, initial.user.id);
});

test("mail reset is private, single use, revokes sessions and preserves Google and admin access", async () => {
  const previous = await request(link, 200, credentials);
  const missing = await request(forgot, 202, { email: "unknown@example.org" });
  assert.deepEqual(await request(forgot, 202, { email }), missing);
  assert.deepEqual(missing, { success: true });
  assert.equal(deliveries.length, 1);
  const { token, address } = deliveries[0];
  assert.equal(address, email);
  assert.ok(rows[0].resetDigest && rows[0].resetDigest !== token);
  await request(reset, 400, { token: "0".repeat(64), password: newPassword });
  await request(reset, 200, { token, password: newPassword });
  await request(reset, 400, { token, password });
  assert.equal(rows[0].resetDigest, undefined);
  await request("/permissions", 401, undefined, previous.token);
  await request("/api/auth/login", 401, { email, password });
  const current = await request("/api/auth/login", 200, { email, password: newPassword });
  await request("/permissions", 200, undefined, current.token);
  assert.equal((await request(google, 200, credentials)).user.id, "original");
});

test("superseded, expired and disabled accounts cannot reset", async () => {
  await request(forgot, 202, { email });
  await request(forgot, 202, { email });
  await request(reset, 400, { token: deliveries[0].token, password: newPassword });
  rows[0].resetExpires = new Date(0);
  await request(reset, 400, { token: deliveries[1].token, password: newPassword });
  await request(forgot, 202, { email });
  rows[0].isActive = false;
  await request(reset, 400, { token: deliveries[2].token, password: newPassword });
  await request(forgot, 202, { email });
  assert.equal(deliveries.length, 3);
  assert.equal(rows[0].password, hash);
});

test("unconfigured recovery fails safely and Google-only accounts receive no email reset", async () => {
  mailReady = false;
  await request(forgot, 503, { email });
  mailReady = true;
  rows = [];
  await request(google, 200, credentials);
  await request(forgot, 202, { email });
  assert.equal(deliveries.length, 0);
});


test("existing Mongoose documents derive methods without a migration", async () => {
  for (const authProvider of ["local", "google"]) {
    const existing = User.hydrate({ name: "Example", email, password: hash, firebaseUid: "uid", authProvider });
    assert.deepEqual(User.loginMethods(existing), { google: true, password: true });
    assert.equal(existing.sessionVersion, 0);
    await existing.validate();
    assert.equal(existing.isModified(), false);
  }
  for (const path of ["password", "resetDigest", "resetExpires", "isAdmin"]) {
    assert.equal(User.schema.path(path).options.select, false);
  }
  assert.ok(User.schema.indexes().some(([keys, opts]) => keys.firebaseUid && opts.unique && opts.sparse));
});
