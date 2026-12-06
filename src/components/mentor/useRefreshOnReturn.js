import { useEffect, useState } from "react";

// A counter that goes up each time the mentor comes back to this tab, so a page can re-read data a
// student may have changed meanwhile - a new handwriting check, for one - without a full reload.
export function useRefreshOnReturn() {
  const [returns, setReturns] = useState(0);
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      setReturns((count) => count + 1);
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return returns;
}
