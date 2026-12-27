import { Server } from "socket.io";
import { sessionCookie, sessionUser } from "./session.js";
import { Notification } from "../models/Notification.js";

export function attachRealtime(server) {
  const origin = process.env.CLIENT_URL;
  const host = new URL(origin).host;
  const io = new Server(server, {
    cors: { origin, credentials: true },
    allowRequest(req, done) {
      // Browsers omit Origin on same-origin polling GETs.
      const { headers, method } = req;
      const local = method === "GET" && headers.origin === undefined &&
        headers["sec-fetch-site"] === "same-origin" &&
        (headers.host === host || headers["x-mandi-session"] === "1");
      done(null, headers.origin === origin || local);
    }
  });
  io.use(async (socket, next) => {
    try {
      const user = await sessionUser(sessionCookie(socket.handshake.headers));
      if (!user?.isActive) return next(new Error("Sign in again"));
      socket.data.userId = String(user._id);
      next();
    } catch {
      next(new Error("Sign in again"));
    }
  });
  io.on("connection", socket => socket.join(socket.data.userId));

  // Change streams see committed writes. Clients fetch the private message through the protected API.
  const stream = Notification.watch([{ $match: { operationType: "insert" } }]);
  stream.on("change", change => io.to(String(change.fullDocument.userId)).emit("notification"));
  stream.on("error", () => console.error("Notification stream unavailable"));
  return async () => {
    await stream.close();
    await io.close();
  };
}
