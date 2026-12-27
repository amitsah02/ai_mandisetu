import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { browserSession } from "./services/session.js";
import { handleError } from "./middleware/validation.js";
import auth from "./routes/authRoutes.js";
import profiles from "./routes/profileRoutes.js";
import admin from "./routes/adminRoutes.js";
import products from "./routes/productRoutes.js";
import orders from "./routes/orderRoutes.js";
import planner from "./routes/plannerRoutes.js";
import shipments from "./routes/shipmentRoutes.js";
import insights, { marketPrices } from "./routes/insightRoutes.js";

const app = express();
if (process.env.TRUST_PROXY_CIDRS) app.set("trust proxy", process.env.TRUST_PROXY_CIDRS.split(",").map(value => value.trim()));
app.use(helmet());
app.get("/healthz", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 2000 });
      return res.json({ status: "ready" });
    }
  } catch {
    // Keep connection errors private.
  }
  res.status(503).json({ status: "unavailable" });
});
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use("/api", rateLimit({ windowMs: 60000, limit: 180, message: { success: false, code: "RATE_LIMIT" } }));
app.use(browserSession);
app.use(express.json({ limit: "24kb" }));

app.get("/api/auth", (req, res) => res.json({ success: true, project: "mandiSetu", status: "mandisetu is running" }));
app.use("/api/auth", auth);
app.use("/api/profiles", profiles);
app.use("/api/admin", admin);
app.use("/api/products", products);
app.use("/api/orders", orders);
app.use("/api/planner", planner);
app.use("/api/shipments", shipments);
app.get("/api/market-prices", marketPrices);
app.use("/api/insights", insights);
app.use(handleError);

export default app;
