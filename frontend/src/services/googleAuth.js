import { GoogleAuthProvider, getRedirectResult, signInWithPopup, signInWithRedirect, signOut } from "firebase/auth";
import { googleAuth } from "../config/firebase";

const pending = "mandi.googleRedirect";

function googleProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

async function identity(auth, { user }) {
  try {
    return { firebaseToken: await user.getIdToken(), email: user.email };
  } finally {
    await signOut(auth);
  }
}

export async function loginWithGoogle() {
  const auth = googleAuth();
  return identity(auth, await signInWithPopup(auth, googleProvider()));
}

export async function redirectToGoogle() {
  const auth = googleAuth();
  try {
    sessionStorage.setItem(pending, "yes");
  } catch {
    throw Object.assign(new Error("Session storage unavailable"), { code: "auth/web-storage-unsupported" });
  }
  try {
    await signInWithRedirect(auth, googleProvider());
  } catch (error) {
    sessionStorage.removeItem(pending);
    throw error;
  }
}

export function hasGoogleRedirect() {
  try {
    return sessionStorage.getItem(pending) === "yes";
  } catch {
    return false;
  }
}

export async function finishGoogleRedirect() {
  sessionStorage.removeItem(pending);
  const auth = googleAuth();
  const result = await getRedirectResult(auth);
  if (!result) throw Object.assign(new Error("No Google result"), { code: "GOOGLE_RETURN_MISSING" });
  return identity(auth, result);
}
