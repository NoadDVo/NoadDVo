import { useSyncExternalStore } from "react";

function subscribe(query: string) {
  return (onChange: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  };
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    subscribe(query),
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Phones and tablets in portrait (< 1024 px): side panel becomes a drawer. */
export const COMPACT_QUERY = "(max-width: 1023.98px)";
/** Phones (< 640 px). */
export const PHONE_QUERY = "(max-width: 639.98px)";

export function useIsCompact(): boolean {
  return useMediaQuery(COMPACT_QUERY);
}

export function useIsPhone(): boolean {
  return useMediaQuery(PHONE_QUERY);
}
