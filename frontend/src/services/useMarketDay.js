import { useEffect, useState } from "react";

const india = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

export function useMarketDay(serverToday = "") {
  const [newDay, setNewDay] = useState("");
  useEffect(() => {
    let timer;
    function nextMidnight() {
      const now = new Date();
      const midnight = Date.parse(india.format(now) + "T00:00:00+05:30") + 86400000;
      timer = setTimeout(() => {
        setNewDay(india.format(new Date()));
        nextMidnight();
      }, midnight - now.getTime());
    }
    nextMidnight();
    return () => clearTimeout(timer);
  }, []);
  return serverToday > newDay ? serverToday : newDay;
}
