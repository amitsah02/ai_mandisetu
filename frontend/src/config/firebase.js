import { initializeApp, getApps, getApp } from "firebase/app";
import { browserPopupRedirectResolver, initializeAuth, inMemoryPersistence } from "firebase/auth";

let auth;
const productionHost = "ai-mandisetu.vercel.app";

export function usesSameOriginGoogleAuth() {
  return globalThis.location?.origin === "https://" + productionHost;
}

export function googleAuth() {
  if (auth) return auth;

  const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    // Only this origin proxies Firebase helpers and has a registered Google callback.
    authDomain: usesSameOriginGoogleAuth() ? productionHost : import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
  if (Object.values(firebaseConfig).some(value => !value?.trim())) {
    throw Object.assign(new Error("Google sign-in unavailable"), { code: "GOOGLE_UNAVAILABLE" });
  }
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  // Firebase tracks redirects separately. Only MandiSetu keeps a login session.
  auth = initializeAuth(app, {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver
  });
  return auth;
}
