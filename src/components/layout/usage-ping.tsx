"use client";

import { useEffect } from "react";
import { utcDay } from "@/lib/dates";
import { fetchJSON } from "@/lib/api";

const KEY_PREFIX = "penny.usagePing.";

/** One heartbeat per open session per UTC day; the server keeps the one-per-day gate. */
export function UsagePing() {
  useEffect(() => {
    try {
      const key = `${KEY_PREFIX}${utcDay(new Date())}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // A blocked storage only means a possible duplicate; the server still keeps one row per day.
    }
    void fetchJSON("/api/usage/ping", { method: "POST" }).catch(() => {});
  }, []);
  return null;
}
