import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { fileURLToPath } from "node:url";

if (!getApps().length) {
    initializeApp({
        credential: cert(process.env.GOOGLE_APPLICATION_CREDENTIALS ||
          fileURLToPath(new URL("../../secrets/firebase-service-account.json", import.meta.url)))
    });
}

export const firebaseAdminAuth = getAuth();
