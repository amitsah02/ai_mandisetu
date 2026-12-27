import "dotenv/config";
import mongoose from "mongoose";
import { serverPort } from "./config/environment.js";
import connectDB from "./config/db.js";
import { attachRealtime } from "./services/realtime.js";
import { releaseExpired } from "./services/orders.js";
import { startPriceSchedule } from "./services/priceSchedule.js";

const port = serverPort(process.env);
const { default: app } = await import("./app.js");
await connectDB();
const server = app.listen(port, () => console.log("Server running on port " + port));
const closeRealtime = attachRealtime(server);
const prices = process.env.PRICE_SCHEDULE === "external" ? null : startPriceSchedule();
let sweep;
const timer = setInterval(() => {
  sweep ??= releaseExpired().catch(() => console.error("Reservation sweep failed")).finally(() => { sweep = null; });
}, 60000).unref();

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  setTimeout(() => process.exit(1), 30000).unref();
  try {
    // Socket.IO closes the attached HTTP listener and its connections.
    await Promise.all([closeRealtime(), prices?.then(job => job.destroy()), sweep]);
    await mongoose.disconnect();
  } catch {
    console.error("Server shutdown failed.");
    process.exitCode = 1;
  }
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
