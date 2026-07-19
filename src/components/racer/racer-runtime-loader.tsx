"use client";

import { useEffect, useState } from "react";

export function RacerRuntimeLoader() {
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let mounted = true;
    const url = new URL(window.location.href);
    let startup: Promise<void>;

    if (url.searchParams.get("runtimeError") === "1") {
      url.searchParams.delete("runtimeError");
      window.history.replaceState(window.history.state, "", url);
      startup = Promise.reject(new Error("Simulated racer runtime startup failure"));
    } else {
      startup = import("@/features/racer/runtime/main.js")
        .then(({ startRacer }) => startRacer());
    }

    void startup.catch((error: unknown) => {
        console.error("Racer runtime failed to start", error);
        if (mounted) {
          setError(error instanceof Error ? error : new Error(String(error)));
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  if (error) throw error;
  return null;
}
