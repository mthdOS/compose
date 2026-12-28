"use client";

import { useSyncExternalStore } from "react";

const subscribeNever = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/** False on the server and while its HTML hydrates, then true. In a render that starts in the browser it is true at once. */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribeNever, getClientSnapshot, getServerSnapshot);
}
