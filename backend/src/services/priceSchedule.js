import cron from "node-cron";
import { refreshPrices, updatePricesOnStartup } from "./reference.js";

async function updatePrices(task, retry = true) {
  try {
    const result = await task();
    if (!result?.error) return;
    console.warn("Market price update failed", result.error);
    if (retry && !["ACCESS_DENIED", "RATE_LIMIT"].includes(result.error)) {
      setTimeout(() => updatePrices(refreshPrices, false), 15 * 60000).unref();
    }
  } catch {
    console.error("Market price cache unavailable");
  }
}

export async function startPriceSchedule() {
  const job = cron.schedule("15 12,20 * * *", () => updatePrices(refreshPrices), {
    timezone: "Asia/Kolkata", noOverlap: true
  });
  await updatePrices(updatePricesOnStartup);
  return job;
}
