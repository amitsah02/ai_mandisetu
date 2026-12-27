import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export function googleAuth() {
  if (Object.values(firebaseConfig).some(value => !value?.trim())) {
    throw Object.assign(new Error("Google sign-in unavailable"), { code: "GOOGLE_UNAVAILABLE" });
  }
  return getAuth(getApps().length ? getApp() : initializeApp(firebaseConfig));
}
