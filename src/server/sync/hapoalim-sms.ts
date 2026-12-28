import "server-only";
import {
  getBankCredentials,
  getRequiresManualTwoFactor,
  setHapoalimDevice,
} from "@/server/db/queries/bank-credentials";
import { randomUUID } from "node:crypto";
import { accessEnabled, currentUser } from "@/server/lib/user-access";
import { pennyEnv } from "@/lib/legacy-names";

export const hapoalimSmsEnabled = () => pennyEnv("HAPOALIM_SMS") === "1";

export function usesHapoalimSms(provider: string, manual: boolean) {
  return provider === "hapoalim" && manual && hapoalimSmsEnabled();
}

// Only the initiating browser tab may see or answer this challenge. The route
// still applies the normal workspace and admin checks on every request.
interface Owner {
  workspaceId: number;
  userId: number | null;
  tab: string;
}
interface Challenge extends Owner {
  step: number;
  finish: (code?: string) => boolean;
}
declare global {
  var __pennyHapoalimSms: Map<string, Challenge> | undefined;
}
const pending = (globalThis.__pennyHapoalimSms ??= new Map<string, Challenge>());

function owner(request: Request, workspaceId: number): Owner | null {
  const tab = request.headers.get("x-penny-otp-tab");
  if (!tab || !/^[a-f0-9]{32}$/.test(tab)) return null;
  const enabled = accessEnabled();
  const user = enabled ? currentUser(request) : null;
  if (enabled && !user?.isAdmin) return null;
  return { tab, workspaceId, userId: user?.id ?? null };
}

function matches(item: Owner, caller: Owner) {
  return (
    item.workspaceId === caller.workspaceId &&
    item.userId === caller.userId &&
    item.tab === caller.tab
  );
}

export function pendingHapoalimSms(request: Request, workspaceId: number) {
  const caller = owner(request, workspaceId);
  if (caller) {
    for (const [id, item] of pending) {
      if (matches(item, caller)) return { id, step: item.step };
    }
  }
  return undefined;
}

export function answerHapoalimSms(
  request: Request,
  workspaceId: number,
  id: string,
  code?: string,
) {
  const caller = owner(request, workspaceId);
  const item = pending.get(id);
  if (!caller || !item || !matches(item, caller)) return false;
  return item.finish(code);
}

export function hapoalimChannel(
  request: Request | undefined,
  workspaceId: number,
  saved?: { id: number; credentials: Record<string, string> },
) {
  if (!request) return undefined;
  const caller = owner(request, workspaceId);
  if (!caller) return undefined;
  const revision = saved?.credentials.hapoalimDeviceTokenGrant;
  const active = () => {
    const actor = owner(request, workspaceId);
    if (request.signal.aborted || !actor || !matches(caller, actor)) return false;
    if (!saved) return true;
    const current = getBankCredentials(workspaceId, saved.id);
    return (
      !!current &&
      getRequiresManualTwoFactor(workspaceId, saved.id) &&
      current.hapoalimDeviceTokenGrant === revision &&
      current.userCode === saved.credentials.userCode &&
      current.password === saved.credentials.password
    );
  };
  const remember =
    saved && revision
      ? (token: string) => {
          if (!active()) return false;
          return setHapoalimDevice(workspaceId, saved.id, true, { revision, token });
        }
      : undefined;
  return {
    remember,
    active,
    signal: request.signal,
    ask: (step: number, worker: AbortSignal) =>
      new Promise<string>((resolve, reject) => {
        const signal = AbortSignal.any([request.signal, worker]);
        const id = randomUUID();
        const cancel = () => finish();
        const timer = setTimeout(cancel, 120_000);
        function finish(code?: string) {
          clearTimeout(timer);
          signal.removeEventListener("abort", cancel);
          pending.delete(id);
          try {
            if (code && active()) {
              resolve(code);
              return true;
            }
          } catch {
            // A failed access check must also settle the pending worker request.
          }
          reject(new Error("Verification cancelled or expired"));
          return !code;
        }
        pending.set(id, { ...caller, step, finish });
        signal.addEventListener("abort", cancel, { once: true });
        if (signal.aborted) cancel();
      }),
  };
}

// Unattended runs never register a browser challenge or supply an answer.
export function scheduledHapoalimChannel(
  workspaceId: number,
  id: number,
  credentials: Record<string, string>,
) {
  const revision = credentials.hapoalimDeviceTokenGrant;
  const active = () =>
    getRequiresManualTwoFactor(workspaceId, id) &&
    getBankCredentials(workspaceId, id)?.hapoalimDeviceTokenGrant === revision;
  if (!revision?.startsWith("scheduled:") || !credentials.otpLongTermToken || !active()) return;
  let challenged = false;
  let next: string | undefined;
  return {
    signal: new AbortController().signal,
    remember(token: string) {
      next = token;
      return true;
    },
    async ask(): Promise<string> {
      challenged = true;
      setHapoalimDevice(workspaceId, id, true, { revision, token: null });
      throw new Error("Manual verification required");
    },
    finish() {
      if (challenged) return "challenge";
      const valid = next
        ? setHapoalimDevice(workspaceId, id, true, { revision, token: next })
        : active();
      return valid ? "active" : "revoked";
    },
  };
}
