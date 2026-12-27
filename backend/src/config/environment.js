export function serverPort(env) {
  const production = env.NODE_ENV === "production";
  const origin = env.CLIENT_URL;
  if (!URL.canParse(origin) || new URL(origin).origin !== origin || !/^https?:\/\//.test(origin)) {
    throw new Error("CLIENT_URL must be one exact browser origin without a path or trailing slash.");
  }
  if (production && !origin.startsWith("https://")) throw new Error("Production CLIENT_URL must use HTTPS.");
  if (!env.JWT_SECRET?.trim() || (production && Buffer.byteLength(env.JWT_SECRET.trim()) < 32)) {
    throw new Error("Set JWT_SECRET using at least 32 random bytes in production.");
  }
  if (env.JWT_EXPIRES_IN && !/^[1-9]\d*(s|m|h|d|w|y)$/.test(env.JWT_EXPIRES_IN)) {
    throw new Error("JWT_EXPIRES_IN must include a positive duration and unit, such as 1d.");
  }
  if (!/^mongodb(\+srv)?:\/\/.+/.test(env.MongoDB_URI || "")) throw new Error("Set a valid MongoDB_URI.");
  const port = Number(env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT.");
  return port;
}
