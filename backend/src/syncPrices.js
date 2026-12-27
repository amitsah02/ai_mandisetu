import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "./config/db.js";
import { refreshPrices } from "./services/reference.js";

if (process.env.NODE_ENV !== "production" || process.env.PRICE_SCHEDULE !== "external") {
  throw new Error("External production scheduling must be enabled.");
}
try {
  await connectDB();
  const result = await refreshPrices();
  if (result?.error) {
    console.error("Price sync failed", result.error);
    process.exitCode = 1;
  } else {
    console.log(result ? "Price records changed: " + result.imported : "Skipped: active import lease");
  }
} catch {
  console.error("Price sync unavailable");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
