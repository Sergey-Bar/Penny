"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  getOfflineQueue,
  OFFLINE_QUEUE_EVENT,
  offlineStorageIsMemory,
  type OfflineQueueSnapshot,
  type QueuedRequest,
} from "@/lib/offline";

export function OfflineQueueStatus() {
  const t = useTranslations("offlineQueue");
  const router = useRouter();
  const queryClient = useQueryClient();
  const busy = useRef(false);
  const [snapshot, setSnapshot] = useState<OfflineQueueSnapshot | null>(null);
  const [requests, setRequests] = useState<QueuedRequest[]>([]);
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [online, setOnline] = useState(
    () => typeof navigator === "undefined" || navigator.onLine !== false,
  );
  const [memoryOnly, setMemoryOnly] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const queue = getOfflineQueue();
      setRequests(await queue.list());
      setSnapshot(await queue.snapshot());
      setMemoryOnly(offlineStorageIsMemory());
    } catch {
      setSnapshot(null);
    }
  }, []);

  const flush = useCallback(async () => {
    if (busy.current) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    busy.current = true;
    setWorking(true);
    try {
      await getOfflineQueue().flush();
      await refresh();
      await queryClient.invalidateQueries();
      router.refresh();
    } catch {
      // The queue stays visible; the next online event retries.
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }, [queryClient, refresh, router]);

  useEffect(() => {
    const queue = getOfflineQueue();
    const start = async () => {
      try {
        await queue.recover();
      } catch {
        // A blocked IndexedDB is reported by the memory-only note below.
      }
      await refresh();
      if (typeof navigator === "undefined" || navigator.onLine !== false) await flush();
    };
    void start();
    const onChange = () => void refresh();
    const onOnline = () => {
      setOnline(true);
      void flush();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener(OFFLINE_QUEUE_EVENT, onChange);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener(OFFLINE_QUEUE_EVENT, onChange);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [flush, refresh]);

  if (!snapshot || snapshot.total === 0) return null;

  const summary =
    snapshot.failed > 0
      ? t("failed", { count: snapshot.failed })
      : t("pending", { count: snapshot.pending });

  const run = async (action: () => Promise<void>) => {
    setWorking(true);
    try {
      await action();
      await refresh();
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="offline-queue-panel"
        className="rounded-full border border-border bg-card px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        {working ? t("syncing") : summary}
      </button>

      {open ? (
        <div
          id="offline-queue-panel"
          role="region"
          aria-label={t("title")}
          className="absolute end-0 z-30 mt-2 w-80 rounded-2xl border border-border bg-card p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">{t("title")}</p>
            {online ? (
              <Button size="xs" variant="outline" onClick={() => void flush()} disabled={working}>
                {working ? t("syncing") : t("syncNow")}
              </Button>
            ) : null}
          </div>
          {memoryOnly ? (
            <p className="mb-2 rounded-xl border border-border bg-background/60 px-2 py-1 text-xs text-muted-foreground">
              {t("memoryOnly")}
            </p>
          ) : null}
          {requests.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="space-y-2">
              {requests.map((request) => (
                <li key={request.id} className="rounded-xl border border-border/70 p-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{t(`labels.${request.label}`)}</p>
                      <p className="truncate text-muted-foreground" title={request.url}>
                        {request.method} {request.url}
                      </p>
                      {request.state === "failed" ? (
                        <p className="mt-1 text-destructive">
                          {t("failedHint")}
                          {request.lastError ? ` (${request.lastError})` : ""}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {request.state === "failed" ? (
                        <>
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => void run(() => getOfflineQueue().retry(request.id))}
                            disabled={working}
                          >
                            {t("retry")}
                          </Button>
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() => void run(() => getOfflineQueue().discard(request.id))}
                            disabled={working}
                          >
                            {t("discard")}
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
