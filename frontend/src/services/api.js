export const origin = import.meta.env.PROD
  ? window.location.origin
  : (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");

export const socketOptions = import.meta.env.PROD
  ? { withCredentials: true, transports: ["polling"], addTrailingSlash: false,
      extraHeaders: { "X-Mandi-Session": "1" } }
  : { withCredentials: true };

export async function api(path, body, token, method, signal) {
  let response;
  try {
    response = await fetch(origin + "/api/" + path, {
      method: method || (body ? "POST" : "GET"),
      credentials: "include",
      cache: "no-store",
      ...(signal && { signal }),
      headers: {
        "X-Mandi-Session": "1",
        ...(body && { "Content-Type": "application/json" }),
        ...(token && { Authorization: "Bearer " + token })
      },
      body: body && JSON.stringify(body)
    });
  } catch (error) {
    throw Object.assign(new Error("Connection unavailable"), { code: signal?.aborted || error.name === "AbortError" ? "TIMEOUT" : "NETWORK" });
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success) {
    const error = new Error("Request failed");
    error.status = response.status;
    error.code = result.code || (response.status >= 500 ? "UNAVAILABLE" : undefined);
    if (!path.startsWith("auth/") && response.status < 500) error.detail = result.message;
    if (path.startsWith("market-prices") && response.status >= 500) error.detail = "Unable to load mandi prices. Please try again.";
    throw error;
  }
  return result;
}

const messages = {
  "GOOGLE_UNAVAILABLE": "Google sign-in is unavailable. Please use email and password.",
  "GOOGLE_RETURN_MISSING": "Google sign-in didn’t finish. Try again or sign in with email.",
  "NETWORK": "We can’t reach MandiSetu. Check your connection and try again.",
  "TIMEOUT": "The request took too long. Please try again.",
  "UNAVAILABLE": "The sign-in service is temporarily unavailable. Please try again shortly.",
  "auth/network-request-failed": "Google couldn’t connect. Check your connection and try again.",
  "auth/unauthorized-domain": "Google sign-in is unavailable on this site. Try your password or contact support.",
  "auth/too-many-requests": "Google sign-in is temporarily paused. Please try again later.",
  "TOKEN_REQUIRED": "Choose a Google account to continue.",
  "auth/popup-closed-by-user": "Google sign-in cancelled. You can try again whenever you're ready.",
  "auth/cancelled-popup-request": "Google sign-in cancelled.",
  "auth/user-cancelled": "Google sign-in cancelled.",
  "auth/redirect-cancelled-by-user": "Google sign-in cancelled.",
  "auth/user-denied": "Google access was declined. Try again or sign in with email.",
  "auth/permission-denied": "Google access was declined. Try again or sign in with email.",
  "auth/web-storage-unsupported": "Google sign-in needs site storage. Allow storage for this site or sign in with email.",
  "auth/popup-blocked": "Allow pop-ups for this site and try again.",
  "INVALID_TOKEN": "Please confirm your Google account again.",
  "INVALID_IDENTITY": "Choose a verified Google account.",
  "GOOGLE_CONFLICT": "We kept your accounts separate for safety. Use your password or choose another Google account. Contact support to review the connection.",
  "INVALID_LOGIN": "Check your email and password, or try Google.",
  "INVALID_PASSWORD": "That password didn’t match. Try again or reset it below.",
  "PASSWORD_FORMAT": "Use at least 8 characters and no more than 72 bytes.",
  "INVALID_DETAILS": "Check your details and try again.",
  "INVALID_EMAIL": "Enter a valid email address.",
  "EMAIL_TAKEN": "You already have an account. Sign in or reset your password.",
  "RESET_EXPIRED": "This link is invalid or has expired. Request another link.",
  "MAIL_UNAVAILABLE": "Email recovery is unavailable right now. If Google is already connected, sign in with Google and change your password in the dashboard.",
  "INACTIVE": "Your account is inactive. Contact support for help.",
  "RATE_LIMIT": "Too many attempts. Please try again in 15 minutes."
};

export const explain = error => Object.hasOwn(messages, error.code) ? messages[error.code] : "We couldn’t complete that request. Please try again.";
