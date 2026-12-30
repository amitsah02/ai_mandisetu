import { useCallback, useEffect, useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { usesSameOriginGoogleAuth } from "../config/firebase";
import { finishGoogleRedirect, hasGoogleRedirect, loginWithGoogle, redirectToGoogle } from "../services/googleAuth";
import { api, explain } from "../services/api";

const screens = {
  login: ["Welcome back", "Sign in to your MandiSetu account.", "Sign in"],
  register: ["Create your account", "One account for buying, selling and transport.", "Create account"],
  link: ["Confirm it’s you", "Enter your current MandiSetu password once to connect Google. You can then sign in either way.", "Connect Google and sign in"],
  forgot: ["Reset your password", "Enter your email to request a secure reset link.", "Send reset link"],
  reset: ["Choose a new password", "Changing your password signs you out on other devices.", "Save password"]
};

export function NewPassword() {
  return <>
    <label>New password<input name="password" type="password" autoComplete="new-password"
      required minLength={8} placeholder="At least 8 characters" /></label>
    <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" required /></label>
  </>;
}

export default function GoogleLogin({ onAuthenticated, recoveryToken, clearRecovery, notice }) {
  const [screen, setScreen] = useState(recoveryToken ? "reset" : "login");
  const [identity, setIdentity] = useState(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState(notice);
  const [busy, setBusy] = useState(() => !recoveryToken && hasGoogleRedirect() ? "google" : "");
  const [title, subtitle, submitLabel] = screens[screen];
  const entry = screen === "login" || screen === "register";
  const linking = screen === "link";

  function go(next, message = "") {
    if (screen === "reset") clearRecovery();
    setScreen(next);
    setIdentity(null);
    setError("");
    setInfo(message);
  }

  const completeGoogle = useCallback((request) => {
    let selected;
    request.then(async result => {
      if (!result) return;
      selected = result;
      setEmail(selected.email || "");
      onAuthenticated(await api("auth/google", { firebaseToken: selected.firebaseToken }));
    }).catch(err => {
      if (selected && err.code === "ACCOUNT_LINK_REQUIRED") {
        setIdentity(selected);
        setScreen("link");
      } else if (["auth/popup-closed-by-user", "auth/cancelled-popup-request",
        "auth/user-cancelled", "auth/redirect-cancelled-by-user"].includes(err.code)) {
        setInfo(explain(err));
      } else {
        setError(explain(err));
      }
    }).finally(() => setBusy(""));
  }, [onAuthenticated]);

  useEffect(() => {
    if (recoveryToken) return;
    function resume(event) {
      if (!hasGoogleRedirect()) return;
      // Back can restore the old Firebase instance with a cached empty result.
      if (event?.persisted) return window.location.reload();
      completeGoogle(finishGoogleRedirect());
    }
    resume();
    window.addEventListener("pageshow", resume);
    return () => window.removeEventListener("pageshow", resume);
  }, [recoveryToken, completeGoogle]);

  function startGoogle() {
    if (busy) return;
    setBusy("google");
    setError("");
    setInfo("");
    if (usesSameOriginGoogleAuth()) {
      completeGoogle(redirectToGoogle());
      return;
    }
    completeGoogle(loginWithGoogle().catch(error => {
      if (error.code !== "auth/popup-blocked") throw error;
      return redirectToGoogle();
    }));
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy("form");
    setError("");
    setInfo("");
    try {
      const { password, confirm } = fields;
      if (confirm !== undefined && password !== confirm) {
        setError("The passwords don’t match. Please enter them again.");
        return;
      }
      if (screen === "forgot") {
        await api("auth/password/forgot", { email });
        go("login", "If a password is set for this email, a link will arrive shortly. It expires in 15 minutes. You can also use a connected Google account.");
      } else if (screen === "reset") {
        await api("auth/password/reset", { token: recoveryToken, password });
        go("login", "Password updated. Sign in with your new password or choose Google to connect it.");
      } else if (linking) {
        onAuthenticated(await api("auth/google/link", { firebaseToken: identity.firebaseToken, password }));
      } else {
        const body = screen === "register"
          ? { name: fields.name, email, password }
          : { email, password };
        onAuthenticated(await api("auth/" + screen, body));
      }
    } catch (err) {
      if (err.code === "RESET_EXPIRED") go("forgot");
      if (err.code === "GOOGLE_CONFLICT" || err.code === "INVALID_TOKEN" || err.code === "EMAIL_TAKEN") go("login");
      setError(explain(err));
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="panel" aria-busy={!!busy}>
      {linking && <ShieldCheck size={34} className="icon" />}
      <h1>{title}</h1>
      <p>{subtitle}</p>
      {linking && <strong className="address">{identity.email}</strong>}
      {error && <p className="error" role="alert">{error}</p>}
      {info && <p className="notice" role="status">{info}</p>}
      {entry && <>
        <button className="google" type="button" onClick={startGoogle} disabled={!!busy}>
          <b aria-hidden="true">G</b>{busy === "google" ? "Opening Google…" : "Continue with Google"}
        </button>
        <div className="divider">or use email</div>
      </>}
      <form key={screen} onSubmit={submit}>
        <fieldset disabled={!!busy}>
          {screen === "register" && <>
            <label>Full name<input name="name" required autoComplete="name" /></label>
          </>}
          {(entry || screen === "forgot") && <label>Email address
            <input name="email" required type="email" autoComplete="username" value={email}
              placeholder="you@example.com" onChange={event => setEmail(event.target.value)} />
          </label>}
          {(screen === "reset" || screen === "register") && <NewPassword />}
          {(screen === "login" || linking) && <>
            <label>{linking ? "Current MandiSetu password" : "Password"}
              <input name="password" required type="password" autoComplete="current-password" />
            </label>
            <button type="button" className="text right" onClick={() => go("forgot")}>Forgot password?</button>
          </>}
          <button type="submit">{busy === "form" ? "Please wait…" : submitLabel} <ArrowRight size={17} /></button>
        </fieldset>
      </form>
      <div className="switch">
        {screen === "login" ? "New to MandiSetu? " : ""}
        <button type="button" className="text" disabled={!!busy}
          onClick={() => go(screen === "login" ? "register" : "login")}>
          {screen === "login" ? "Create an account" : "Back to sign in"}
        </button>
      </div>
    </section>
  );
}
