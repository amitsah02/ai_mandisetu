import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { serverPort } from "../src/config/environment.js";
import { matchesDatabase } from "../src/config/db.js";

test("production requires an exact database match, including the driver's default name", () => {
  const uri = "mongodb://localhost:27017/";
  assert.equal(matchesDatabase(uri, undefined), false);
  assert.equal(matchesDatabase(uri, "different"), false);
  assert.equal(matchesDatabase(uri, "test"), true);
  assert.equal(matchesDatabase(uri + "test", "test"), true);
  assert.equal(matchesDatabase(uri + "different", "test"), false);
  assert.equal(matchesDatabase(uri + "isolated", "isolated"), true);
});

const settings = {
  NODE_ENV: "production", CLIENT_URL: "https://market.example",
  JWT_SECRET: randomBytes(32).toString("hex"), MongoDB_URI: "mongodb://localhost/isolated"
};

test("startup accepts an exact origin and validates production credentials without printing them", () => {
  assert.equal(serverPort(settings), 5000);
  assert.equal(serverPort({ ...settings, NODE_ENV: "development", CLIENT_URL: "http://localhost:5173", PORT: "5001" }), 5001);
  for (const CLIENT_URL of ["*", "", "http://market.example", "https://market.example/", "https://market.example/path"]) {
    assert.throws(() => serverPort({ ...settings, CLIENT_URL }), /CLIENT_URL/);
  }
  for (const [key, value] of Object.entries({ JWT_SECRET: "short", MongoDB_URI: "", PORT: "70000", JWT_EXPIRES_IN: "0d" })) {
    assert.throws(() => serverPort({ ...settings, [key]: value }), new RegExp(key));
  }
});
