import { GoogleAuthProvider, signInWithPopup, signOut, inMemoryPersistence, setPersistence } from "firebase/auth";
import { googleAuth } from "../config/firebase";

// Only MandiSetu owns the app session. Keep Firebase credentials out of browser storage.
let ready;

export async function loginWithGoogle() {
  const auth = googleAuth();
  ready ??= setPersistence(auth, inMemoryPersistence);
  await ready;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const { user } = await signInWithPopup(auth, provider);
  try {
    return { firebaseToken: await user.getIdToken(), email: user.email };
  } finally {
    await signOut(auth);
  }
}
