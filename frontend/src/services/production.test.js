// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import config from "../../vercel.json";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

test("production ignores direct API overrides and keeps cookies and polling on the frontend origin", async () => {
  vi.stubEnv("PROD", true);
  vi.stubEnv("VITE_API_URL", "https://other.example");
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true }) });
  vi.stubGlobal("fetch", fetch);
  const { api, socketOptions, origin } = await import("./api");
  await api("auth/session");
  expect(origin).toBe(location.origin);
  expect(fetch).toHaveBeenCalledWith(location.origin + "/api/auth/session", expect.objectContaining({
    credentials: "include", headers: { "X-Mandi-Session": "1" }
  }));
  expect(socketOptions).toMatchObject({ transports: ["polling"], addTrailingSlash: false,
    withCredentials: true, extraHeaders: { "X-Mandi-Session": "1" } });
});

test("Firebase auth, API, polling and health rewrites precede React deep links", () => {
  const backend = "https://ai-mandisetu.onrender.com";
  expect(config.rewrites).toEqual([
    { source: "/__/auth/:path*", destination: "https://hbplus-auth-18721.firebaseapp.com/__/auth/:path*" },
    { source: "/api/:path*", destination: backend + "/api/:path*" },
    { source: "/socket.io", destination: backend + "/socket.io/" },
    { source: "/healthz", destination: backend + "/healthz" },
    { source: "/(.*)", destination: "/index.html" }
  ]);
});

test("Firebase helpers never receive MandiSetu session headers", () => {
  const [rule] = config.routes;
  const paths = new RegExp(rule.src);
  expect(paths.test("/__/auth/handler")).toBe(true);
  expect(paths.test("/__/auth/iframe.js")).toBe(true);
  expect(paths.test("/api/auth/session")).toBe(false);
  expect(rule.continue).toBe(true);
  expect(rule.transforms).toEqual(["cookie", "authorization"].map(key => ({
    type: "request.headers", op: "delete", target: { key }
  })));
});

test("missing Firebase settings only disable Google login", async () => {
  vi.stubEnv("VITE_FIREBASE_API_KEY", "");
  const { loginWithGoogle } = await import("./googleAuth");
  await expect(loginWithGoogle()).rejects.toMatchObject({ code: "GOOGLE_UNAVAILABLE" });
});
