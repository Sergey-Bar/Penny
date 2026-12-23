import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, Platform, type AppStateStatus } from "react-native";
import type { CompanionSnapshot } from "@penny/contracts";
import {
  ApiFailure,
  fetchSnapshot,
  pairWithCore,
  refreshWithCore,
} from "./api/client";
import { DEMO_SNAPSHOT } from "./demo";
import { DEFAULT_LOCALE, type Locale } from "./i18n";
import { authenticateLocally, canAuthenticateLocally } from "./security/app-lock";
import { base64urlDecode } from "./security/encoding";
import {
  clearAccessTokenInMemory,
  generateDeviceKeyPair,
  getAccessTokenInMemory,
  setAccessTokenInMemory,
} from "./security/keys";
import {
  clearStoredPairing,
  getOrCreateCacheKey,
  loadStoredPairing,
  saveStoredPairing,
  updateStoredRefreshToken,
} from "./security/secure-store";
import {
  clearCachedSnapshot,
  closeEncryptedCache,
  openEncryptedCache,
  readCachedSnapshot,
  writeCachedSnapshot,
} from "./security/sqlcipher";
import {
  INITIAL_SNAPSHOT_STATE,
  shouldPoll,
  shouldRequireLock,
  snapshotReducer,
  type SnapshotViewState,
} from "./sync/state-machine";

export interface PairingSecretInput {
  host: string;
  baseUrl: string;
  challenge: string;
  code: string;
}

export interface SessionContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  paired: boolean;
  ready: boolean;
  locked: boolean;
  demo: boolean;
  revokeNotice: boolean;
  snapshotState: SnapshotViewState;
  snapshot: CompanionSnapshot | null;
  pairingBusy: boolean;
  pairingError: string | null;
  unlock: () => Promise<void>;
  pair: (input: PairingSecretInput, deviceName: string) => Promise<boolean>;
  refreshNow: () => Promise<void>;
  enableDemo: () => void;
  disableDemo: () => void;
  unpair: () => Promise<void>;
  lockNow: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}

const CLOCK = {
  now: () => Date.now(),
  nonce: () => {
    const bytes = new Uint8Array(18);
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
    return base64urlEncodeBytes(bytes);
  },
};

function base64urlEncodeBytes(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index] ?? 0;
    const b = bytes[index + 1];
    const c = bytes[index + 2];
    const triple = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    output += alphabet[(triple >> 18) & 63];
    output += alphabet[(triple >> 12) & 63];
    if (b !== undefined) output += alphabet[(triple >> 6) & 63];
    if (c !== undefined) output += alphabet[triple & 63];
  }
  return output;
}

interface ActivePairing {
  baseUrl: string;
  keyId: string;
  privateKey: Uint8Array;
  refreshToken: string;
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  const [ready, setReady] = useState(false);
  const [paired, setPaired] = useState(false);
  const [locked, setLocked] = useState(false);
  const [demo, setDemo] = useState(false);
  const [revokeNotice, setRevokeNotice] = useState(false);
  const [snapshotState, setSnapshotState] = useState<SnapshotViewState>(INITIAL_SNAPSHOT_STATE);
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairingError, setPairingError] = useState<string | null>(null);
  const activeRef = useRef<ActivePairing | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const backgroundAtRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollingRef = useRef(false);

  const clearSensitive = useCallback(() => {
    clearAccessTokenInMemory();
    setSnapshotState(snapshotReducer(INITIAL_SNAPSHOT_STATE, { type: "clear_for_lock" }));
  }, []);

  const softLock = useCallback(() => {
    clearSensitive();
    setLocked(true);
  }, [clearSensitive]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await loadStoredPairing();
        if (cancelled) return;
        if (stored) {
          activeRef.current = {
            baseUrl: `https://${stored.host}`,
            keyId: stored.keyId,
            privateKey: base64urlDecode(stored.privateKey),
            refreshToken: stored.refreshToken,
          };
          setPaired(true);
          const cacheKey = await getOrCreateCacheKey();
          const db = openEncryptedCache(cacheKey);
          void db;
          const cached = readCachedSnapshot();
          if (cached) {
            setSnapshotState((state) =>
              snapshotReducer(state, {
                type: "success",
                at: cached.savedAt,
                snapshot: cached.snapshot,
                etag: cached.etag,
              }),
            );
          }
          const canLock = await canAuthenticateLocally();
          if (canLock) setLocked(true);
        }
      } catch {
        setPaired(false);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      const previous = appStateRef.current;
      appStateRef.current = next;
      if (/inactive|background/.test(next)) {
        if (previous === "active") backgroundAtRef.current = Date.now();
        return;
      }
      if (next === "active") {
        if (shouldRequireLock(backgroundAtRef.current, Date.now())) {
          softLock();
        }
        backgroundAtRef.current = null;
      }
    });
    return () => subscription.remove();
  }, [softLock]);

  const ensureAccessToken = useCallback(async (): Promise<string | null> => {
    const existing = getAccessTokenInMemory();
    if (existing) return existing;
    const active = activeRef.current;
    if (!active) return null;
    const tokens = await refreshWithCore(fetch, {
      baseUrl: active.baseUrl,
      keyId: active.keyId,
      privateKey: active.privateKey,
      refreshToken: active.refreshToken,
      clock: CLOCK,
    });
    active.refreshToken = tokens.refreshToken;
    await updateStoredRefreshToken(tokens.refreshToken);
    setAccessTokenInMemory(tokens.accessToken);
    return tokens.accessToken;
  }, []);

  const pollOnce = useCallback(async () => {
    const active = activeRef.current;
    if (!active || locked || demo) return;
    const at = Date.now();
    setSnapshotState((state) => snapshotReducer(state, { type: "start", at }));
    try {
      let token = await ensureAccessToken();
      if (!token) return;
      let result;
      try {
        result = await fetchSnapshot(fetch, {
          baseUrl: active.baseUrl,
          accessToken: token,
          privateKey: active.privateKey,
          etag: snapshotState.etag,
          clock: CLOCK,
        });
      } catch (error) {
        if (error instanceof ApiFailure && error.kind === "unauthorized") {
          setAccessTokenInMemory(null);
          token = await ensureAccessToken();
          if (!token) throw error;
          result = await fetchSnapshot(fetch, {
            baseUrl: active.baseUrl,
            accessToken: token,
            privateKey: active.privateKey,
            etag: snapshotState.etag,
            clock: CLOCK,
          });
        } else {
          throw error;
        }
      }
      const now = Date.now();
      if (result.kind === "not_modified") {
        setSnapshotState((state) => snapshotReducer(state, { type: "not_modified", at: now }));
      } else {
        setSnapshotState((state) =>
          snapshotReducer(state, {
            type: "success",
            at: now,
            snapshot: result.snapshot,
            etag: result.etag,
          }),
        );
        const cacheKey = await getOrCreateCacheKey();
        openEncryptedCache(cacheKey);
        writeCachedSnapshot(result.snapshot, result.etag, now);
      }
      setRevokeNotice(false);
    } catch (error) {
      const now = Date.now();
      if (error instanceof ApiFailure) {
        if (error.kind === "revoked" || error.kind === "unauthorized") {
          await clearStoredPairing();
          activeRef.current = null;
          setPaired(false);
          clearAccessTokenInMemory();
          clearCachedSnapshot();
          closeEncryptedCache();
          setRevokeNotice(true);
          setSnapshotState(INITIAL_SNAPSHOT_STATE);
          return;
        }
        if (error.kind === "locked") {
          clearSensitive();
          setLocked(true);
          return;
        }
        const kind =
          error.kind === "rate_limited"
            ? "rate_limited"
            : error.kind === "offline"
              ? "offline"
              : "http";
        setSnapshotState((state) =>
          snapshotReducer(state, {
            type: "failure",
            at: now,
            kind,
            retryAfterMs: error.retryAfterMs ?? null,
          }),
        );
        return;
      }
      setSnapshotState((state) =>
        snapshotReducer(state, { type: "failure", at: now, kind: "offline" }),
      );
    }
  }, [clearSensitive, demo, ensureAccessToken, locked, snapshotState.etag]);

  const pollingEnabled = shouldPoll({
    appActive: appStateRef.current === "active",
    locked,
    paired,
    revoked: revokeNotice,
  });

  useEffect(() => {
    if (!pollingEnabled || demo) return;
    let cancelled = false;
    const schedule = (delay: number) => {
      if (cancelled) return;
      timerRef.current = setTimeout(() => {
        void (async () => {
          if (pollingRef.current) return;
          pollingRef.current = true;
          try {
            await pollOnce();
          } finally {
            pollingRef.current = false;
          }
          if (cancelled) return;
          setSnapshotState((current) => {
            const next =
              current.phase === "ready" && current.failure === null
                ? 10_000
                : current.nextDelayMs ?? 10_000;
            schedule(next);
            return current;
          });
        })();
      }, delay);
    };
    schedule(0);
    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [demo, pollingEnabled, pollOnce]);

  const unlock = useCallback(async () => {
    const result = await authenticateLocally("Déverrouiller Penny");
    if (result.unlocked) {
      setLocked(false);
      setSnapshotState((state) =>
        snapshotReducer(state, { type: "foreground", at: Date.now() }),
      );
    }
  }, []);

  const pair = useCallback(async (input: PairingSecretInput, deviceName: string) => {
    setPairingBusy(true);
    setPairingError(null);
    try {
      const key = generateDeviceKeyPair();
      const pairedResponse = await pairWithCore(fetch, {
        host: input.host,
        baseUrl: input.baseUrl,
        challenge: input.challenge,
        code: input.code,
        name: deviceName.trim() || "Phone",
        platform: Platform.OS === "android" ? "android" : "ios",
        key,
      });
      await saveStoredPairing({
        deviceId: pairedResponse.deviceId,
        keyId: key.keyId,
        host: input.host,
        privateKey: encodeBase64Url(key.privateKey),
        refreshToken: pairedResponse.refreshToken,
      });
      activeRef.current = {
        baseUrl: input.baseUrl,
        keyId: key.keyId,
        privateKey: key.privateKey,
        refreshToken: pairedResponse.refreshToken,
      };
      setAccessTokenInMemory(pairedResponse.accessToken);
      setPaired(true);
      setDemo(false);
      setRevokeNotice(false);
      setLocked(false);
      setSnapshotState(INITIAL_SNAPSHOT_STATE);
      return true;
    } catch (error) {
      if (error instanceof ApiFailure && error.kind === "locked") {
        setPairingError("pairingLocked");
      } else if (error instanceof ApiFailure && error.status === 400) {
        setPairingError("pairingHostInvalid");
      } else {
        setPairingError("pairingFailed");
      }
      return false;
    } finally {
      setPairingBusy(false);
    }
  }, []);

  const refreshNow = useCallback(async () => {
    if (demo) return;
    clearAccessTokenInMemory();
    await pollOnce();
  }, [demo, pollOnce]);

  const enableDemo = useCallback(() => {
    clearSensitive();
    setDemo(true);
    setLocked(false);
    setSnapshotState(
      snapshotReducer(INITIAL_SNAPSHOT_STATE, {
        type: "success",
        at: Date.now(),
        snapshot: DEMO_SNAPSHOT,
        etag: null,
      }),
    );
  }, [clearSensitive]);

  const disableDemo = useCallback(() => {
    setDemo(false);
    setSnapshotState(INITIAL_SNAPSHOT_STATE);
  }, []);

  const unpair = useCallback(async () => {
    await clearStoredPairing();
    activeRef.current = null;
    clearSensitive();
    clearCachedSnapshot();
    closeEncryptedCache();
    setPaired(false);
    setLocked(false);
    setRevokeNotice(false);
    setDemo(false);
    setSnapshotState(INITIAL_SNAPSHOT_STATE);
  }, [clearSensitive]);

  const lockNow = useCallback(() => {
    softLock();
  }, [softLock]);

  const value = useMemo<SessionContextValue>(
    () => ({
      locale,
      setLocale,
      paired,
      ready,
      locked,
      demo,
      revokeNotice,
      snapshotState,
      snapshot: snapshotState.snapshot,
      pairingBusy,
      pairingError,
      unlock,
      pair,
      refreshNow,
      enableDemo,
      disableDemo,
      unpair,
      lockNow,
    }),
    [
      demo,
      disableDemo,
      enableDemo,
      locale,
      lockNow,
      locked,
      paired,
      pair,
      pairingBusy,
      pairingError,
      ready,
      refreshNow,
      revokeNotice,
      snapshotState,
      unpair,
      unlock,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

function encodeBase64Url(bytes: Uint8Array): string {
  return base64urlEncodeBytes(bytes);
}
