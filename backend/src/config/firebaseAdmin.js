import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

function credentialPath() {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return process.env.GOOGLE_APPLICATION_CREDENTIALS;
  const mounted = "/etc/secrets/firebase-service-account.json";
  if (existsSync(mounted)) return mounted;
  return fileURLToPath(new URL("../../secrets/firebase-service-account.json", import.meta.url));
}

function loadAuth() {
  try {
    if (getApps().length) return getAuth();
    initializeApp({ credential: cert(credentialPath()) });
    return getAuth();
  } catch {
    console.error("Google login disabled: check GOOGLE_APPLICATION_CREDENTIALS and Firebase Admin secret file.");
    return null;
  }
}

export const firebaseAdminAuth = loadAuth();
