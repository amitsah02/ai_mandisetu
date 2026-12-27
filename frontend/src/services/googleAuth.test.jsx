// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getRedirectResult, initializeAuth, inMemoryPersistence, signInWithPopup, signInWithRedirect, signOut } from "firebase/auth";
import GoogleLogin from "../components/GoogleLogin";
import { hasGoogleRedirect, loginWithGoogle, redirectToGoogle } from "./googleAuth";

vi.mock("firebase/app", () => ({ getApps: () => [], initializeApp: () => ({}) }));
vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class { setCustomParameters() {} },
  inMemoryPersistence: {}, browserPopupRedirectResolver: {},
  initializeAuth: vi.fn(() => ({})), signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(), getRedirectResult: vi.fn(), signOut: vi.fn()
}));

const user = { email: "buyer@example.org", getIdToken: vi.fn() };
const click = name => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  for (const field of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "APP_ID"]) {
    vi.stubEnv("VITE_FIREBASE_" + field, "fixture");
  }
  vi.stubGlobal("fetch", vi.fn());
  user.getIdToken.mockResolvedValue("test-token");
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

test("Google opens on the click without awaiting a persistence change", async () => {
  signInWithPopup.mockResolvedValueOnce({ user });
  const login = loginWithGoogle();
  expect(signInWithPopup).toHaveBeenCalledTimes(1);
  expect(initializeAuth).toHaveBeenCalledWith({}, expect.objectContaining({ persistence: inMemoryPersistence }));
  await expect(login).resolves.toEqual({ firebaseToken: "test-token", email: user.email });
  expect(signOut).toHaveBeenCalledTimes(1);
});

test("blocked popup offers a same-tab choice and only a verified return reaches linking", async () => {
  signInWithPopup.mockRejectedValueOnce({ code: "auth/popup-blocked" });
  const first = render(<GoogleLogin />);
  click("Continue with Google");
  await screen.findByText("Continue in this tab");
  expect(signInWithRedirect).not.toHaveBeenCalled();
  click("Continue in this tab");
  expect(signInWithRedirect).toHaveBeenCalledTimes(1);
  expect(hasGoogleRedirect()).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  first.unmount();

  getRedirectResult.mockResolvedValueOnce({ user });
  fetch.mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ code: "ACCOUNT_LINK_REQUIRED" }) });
  render(<StrictMode><GoogleLogin /></StrictMode>);
  await screen.findByText("Confirm it’s you");
  expect(getRedirectResult).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toMatch(/auth\/google$/);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ firebaseToken: "test-token" });
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(sessionStorage.length + localStorage.length).toBe(0);
});

test("empty redirect result leaves email login usable and never retries automatically", async () => {
  await redirectToGoogle();
  getRedirectResult.mockResolvedValueOnce(null);
  render(<GoogleLogin />);
  await screen.findByText(/Google didn’t return/);
  expect(screen.getByRole("button", { name: "Sign in" }).disabled).toBe(false);
  expect(hasGoogleRedirect()).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

test("failed redirect clears pending state and failed token retrieval signs out", async () => {
  signInWithRedirect.mockRejectedValueOnce({ code: "auth/network-request-failed" });
  await expect(redirectToGoogle()).rejects.toMatchObject({ code: "auth/network-request-failed" });
  expect(hasGoogleRedirect()).toBe(false);
  signInWithPopup.mockResolvedValueOnce({ user });
  user.getIdToken.mockRejectedValueOnce(new Error("offline"));
  await expect(loginWithGoogle()).rejects.toThrow("offline");
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(fetch).not.toHaveBeenCalled();
});
