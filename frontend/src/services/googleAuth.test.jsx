// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { initializeApp } from "firebase/app";
import { getRedirectResult, initializeAuth, inMemoryPersistence, signInWithPopup, signInWithRedirect, signOut } from "firebase/auth";

vi.mock("firebase/app", () => ({ getApps: () => [], initializeApp: vi.fn(() => ({})) }));
vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class { setCustomParameters() {} },
  inMemoryPersistence: {}, browserPopupRedirectResolver: {},
  initializeAuth: vi.fn(() => ({})), signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(), getRedirectResult: vi.fn(), signOut: vi.fn()
}));

const user = { email: "buyer@example.org", getIdToken: vi.fn() };
const click = name => fireEvent.click(screen.getByRole("button", { name }));
let GoogleLogin, hasGoogleRedirect, loginWithGoogle, redirectToGoogle;

beforeEach(async () => {
  for (const field of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "APP_ID"]) {
    vi.stubEnv("VITE_FIREBASE_" + field, "fixture");
  }
  vi.stubEnv("VITE_FIREBASE_AUTH_DOMAIN", "hbplus-auth-18721.firebaseapp.com");
  vi.stubGlobal("location", { origin: "http://localhost:5173" });
  vi.stubGlobal("fetch", vi.fn());
  user.getIdToken.mockResolvedValue("test-token");
  vi.resetModules();
  ({ default: GoogleLogin } = await import("../components/GoogleLogin"));
  ({ hasGoogleRedirect, loginWithGoogle, redirectToGoogle } = await import("./googleAuth"));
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
  expect(initializeApp).toHaveBeenCalledWith(expect.objectContaining({ authDomain: "hbplus-auth-18721.firebaseapp.com" }));
  expect(initializeAuth).toHaveBeenCalledWith({}, expect.objectContaining({ persistence: inMemoryPersistence }));
  await expect(login).resolves.toEqual({ firebaseToken: "test-token", email: user.email });
  expect(signOut).toHaveBeenCalledTimes(1);
});

test("production password re-verification uses a same-origin popup", async () => {
  vi.stubGlobal("location", { origin: "https://ai-mandisetu.vercel.app" });
  signInWithPopup.mockResolvedValueOnce({ user });
  await expect(loginWithGoogle()).resolves.toMatchObject({ email: user.email });
  expect(initializeApp).toHaveBeenCalledWith(expect.objectContaining({ authDomain: "ai-mandisetu.vercel.app" }));
  expect(signInWithPopup).toHaveBeenCalledTimes(1);
  expect(signInWithRedirect).not.toHaveBeenCalled();
  expect(hasGoogleRedirect()).toBe(false);
});

test("production login uses a same-origin redirect on the first click and exchanges a verified result once", async () => {
  vi.stubGlobal("location", { origin: "https://ai-mandisetu.vercel.app" });
  const first = render(<GoogleLogin />);
  click("Continue with Google");
  expect(signInWithRedirect).toHaveBeenCalledTimes(1);
  expect(initializeApp).toHaveBeenCalledWith(expect.objectContaining({ authDomain: "ai-mandisetu.vercel.app" }));
  expect(signInWithPopup).not.toHaveBeenCalled();
  expect(hasGoogleRedirect()).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  first.unmount();

  const onAuthenticated = vi.fn();
  const session = { success: true, user: { email: user.email } };
  getRedirectResult.mockResolvedValueOnce({ user });
  fetch.mockResolvedValueOnce({ ok: true, json: async () => session });
  render(<StrictMode><GoogleLogin onAuthenticated={onAuthenticated} /></StrictMode>);
  await vi.waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith(session));
  expect(getRedirectResult).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ firebaseToken: "test-token" });
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(hasGoogleRedirect()).toBe(false);
});

test("registration uses the same fallback and still requires a password to link", async () => {
  signInWithPopup.mockRejectedValueOnce({ code: "auth/popup-blocked" });
  const first = render(<GoogleLogin />);
  click("Create an account");
  click("Continue with Google");
  await vi.waitFor(() => expect(signInWithRedirect).toHaveBeenCalledTimes(1));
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
  await screen.findByText(/Google sign-in didn’t finish/);
  expect(screen.getByRole("button", { name: "Sign in" }).disabled).toBe(false);
  expect(hasGoogleRedirect()).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

test("Back from Google reloads a frozen page once while a redirect is pending", async () => {
  const reload = vi.fn();
  vi.stubGlobal("location", { origin: "https://ai-mandisetu.vercel.app", reload });
  const view = render(<GoogleLogin />);
  const back = () => fireEvent(window, new PageTransitionEvent("pageshow", { persisted: true }));
  back();
  expect(reload).not.toHaveBeenCalled();
  await redirectToGoogle();
  back();
  expect(reload).toHaveBeenCalledTimes(1);
  view.unmount();
  getRedirectResult.mockResolvedValueOnce(null);
  render(<GoogleLogin />);
  await screen.findByText(/Google sign-in didn’t finish/);
  back();
  expect(reload).toHaveBeenCalledTimes(1);
  expect(fetch).not.toHaveBeenCalled();
});

test("denied session storage prevents redirect without disabling email sign-in", async () => {
  const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Blocked", "SecurityError");
  });
  try {
    signInWithPopup.mockRejectedValueOnce({ code: "auth/popup-blocked" });
    render(<GoogleLogin />);
    click("Continue with Google");
    await screen.findByText(/needs site storage/);
    expect(screen.getByRole("button", { name: "Sign in" }).disabled).toBe(false);
    expect(signInWithRedirect).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    set.mockRestore();
  }
});

test.each([
  ["auth/popup-closed-by-user", /sign-in cancelled/],
  ["auth/user-cancelled", /sign-in cancelled/],
  ["auth/user-denied", /access was declined/],
  ["auth/permission-denied", /access was declined/]
])("never redirects or posts after %s", async (code, message) => {
  signInWithPopup.mockRejectedValueOnce({ code });
  render(<GoogleLogin />);
  click("Continue with Google");
  await screen.findByText(message);
  expect(signInWithRedirect).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

test("returning from a denied redirect leaves the email form available", async () => {
  await redirectToGoogle();
  getRedirectResult.mockRejectedValueOnce({ code: "auth/user-denied" });
  render(<StrictMode><GoogleLogin /></StrictMode>);
  await screen.findByText(/access was declined/);
  expect(screen.getByRole("button", { name: "Sign in" }).disabled).toBe(false);
  expect(getRedirectResult).toHaveBeenCalledTimes(1);
  expect(hasGoogleRedirect()).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

test("a blocked popup cannot send a password re-verification through a redirect", async () => {
  vi.stubGlobal("location", { origin: "https://ai-mandisetu.vercel.app" });
  signInWithPopup.mockRejectedValueOnce({ code: "auth/popup-blocked" });
  await expect(loginWithGoogle()).rejects.toMatchObject({ code: "auth/popup-blocked" });
  expect(signInWithRedirect).not.toHaveBeenCalled();
  expect(hasGoogleRedirect()).toBe(false);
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
