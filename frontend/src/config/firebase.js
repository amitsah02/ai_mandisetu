import { initializeApp, getApps, getApp } from "firebase/app";
import { browserPopupRedirectResolver, initializeAuth, inMemoryPersistence } from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let auth;

export function googleAuth() {
  if (Object.values(firebaseConfig).some(value => !value?.trim())) {
    throw Object.assign(new Error("Google sign-in unavailable"), { code: "GOOGLE_UNAVAILABLE" });
  }
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  // Choose persistence at initialization so a click can open Google immediately.
  auth ??= initializeAuth(app, {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver
  });
  return auth;
}
