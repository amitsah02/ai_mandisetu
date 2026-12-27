import { GoogleAuthProvider, signInWithPopup, signOut, inMemoryPersistence, setPersistence } from "firebase/auth";
import { auth } from "../config/firebase";

// Only MandiSetu owns the app session. Keep Firebase credentials out of browser storage.
const ready = setPersistence(auth, inMemoryPersistence);

export async function loginWithGoogle() {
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
