import { useEffect, useState } from "react";
import { api } from "./api";

// Loads one API path and exposes a retry for the error state.
export function useData(path, updates) {
  const [state, setState] = useState({ loading: true });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api(path).then(data => active && setState({ data }))
      .catch(() => active && setState({ failed: true }));
    return () => { active = false; };
  }, [path, attempt, updates]);
  return { ...state, retry: () => { setState({ loading: true }); setAttempt(n => n + 1); } };
}
