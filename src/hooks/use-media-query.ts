"use client";

import * as React from "react";

/** true quando a media query bate (ex.: "(max-width: 639px)"). No servidor, sempre false. */
export function useMediaQuery(query: string) {
  return React.useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const useIsMobile = () => useMediaQuery("(max-width: 639px)");
