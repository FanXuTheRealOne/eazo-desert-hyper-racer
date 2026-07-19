"use client";

import { useEffect } from "react";

export function RacerRuntimeLoader() {
  useEffect(() => {
    void import("@/features/racer/runtime/main.js")
      .then(({ startRacer }) => startRacer())
      .catch((error: unknown) => {
        console.error("Racer runtime failed to start", error);
        document.querySelector("#loading")?.classList.add("has-error");
      });
  }, []);

  return null;
}
