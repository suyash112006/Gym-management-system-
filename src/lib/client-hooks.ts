"use client";

import { useSyncExternalStore } from "react";

let browserTimestamp = 0;

function subscribeToClientClock() {
  return () => undefined;
}

function getClientTimestamp() {
  if (typeof window === "undefined") return 0;
  if (!browserTimestamp) browserTimestamp = Date.now();
  return browserTimestamp;
}

function getLocalToday() {
  const timestamp = getClientTimestamp();
  if (!timestamp) return "";
  const date = new Date(timestamp);
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 10);
}

export function useLocalToday() {
  return useSyncExternalStore(subscribeToClientClock, getLocalToday, () => "");
}

export function useCurrentTimestamp() {
  return useSyncExternalStore(subscribeToClientClock, getClientTimestamp, () => 0);
}
