import jwt from "jsonwebtoken";
import User from "../models/User.js";

export function sessionCookie(headers) {
  const prefix = "mandi_session=";
  return headers.cookie?.split(/;\s*/).find(item => item.startsWith(prefix))?.slice(prefix.length);
}

export function browserSession(req, res, next) {
  if (req.get("X-Mandi-Session") === "1") {
    const origin = req.get("Origin");
    if (!process.env.CLIENT_URL || (origin && origin !== process.env.CLIENT_URL) ||
        (!origin && !["GET", "HEAD"].includes(req.method))) {
      return res.status(403).json({ success: false, message: "Invalid site origin." });
    }
    res.locals.browser = true;
    req.cookieToken = sessionCookie(req.headers);
  }
  next();
}

export function cookieOptions() {
  return { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/" };
}

export async function sessionUser(token) {
  const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  if (!Number.isSafeInteger(decoded?.exp) || typeof decoded.userId !== "string" || !decoded.userId) return null;
  const user = await User.findById(decoded.userId).select("-password");
  if (!user || (decoded.version ?? 0) !== (user.sessionVersion ?? 0)) return null;
  return user;
}
