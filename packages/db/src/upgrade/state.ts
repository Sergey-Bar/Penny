export const UPGRADE_PHASES = [
  "idle",
  "preflight",
  "backup",
  "prepare",
  "copy",
  "verify",
  "cutover",
  "wake",
  "done",
  "rollback",
  "rolled_back",
] as const;

export type UpgradePhase = (typeof UPGRADE_PHASES)[number];
export type UpgradeStatus = "idle" | "running" | "failed" | "completed" | "rolled_back";

export interface UpgradeError {
  code: string;
  message: string;
  retryable: boolean;
  resumable: boolean;
  rollbackAvailable: boolean;
}

export interface UpgradeBackup {
  path: string;
  sha256: string;
  size: number;
  createdAt: string;
}

export interface UpgradeProgress {
  phase: UpgradePhase;
  table: string | null;
  rowsCopied: number;
  rowsTotal: number;
  rowsPerSecond: number;
  etaSeconds: number | null;
  percent: number;
}

export interface UpgradeState {
  phase: UpgradePhase;
  status: UpgradeStatus;
  startedAt: string | null;
  updatedAt: string | null;
  error: UpgradeError | null;
  progress: UpgradeProgress;
  backup: UpgradeBackup | null;
  resumeAvailable: boolean;
  rollbackAvailable: boolean;
  report: Record<string, unknown> | null;
}

export type UpgradeEvent =
  | { type: "START"; at: string }
  | { type: "PREFLIGHT_OK"; at: string; rowsTotal: number }
  | { type: "PREFLIGHT_FAILED"; at: string; error: Omit<UpgradeError, "rollbackAvailable"> }
  | { type: "BACKUP_OK"; at: string; backup: UpgradeBackup }
  | { type: "BACKUP_FAILED"; at: string; error: Omit<UpgradeError, "rollbackAvailable"> }
  | { type: "PREPARE_OK"; at: string }
  | { type: "PREPARE_FAILED"; at: string; error: Omit<UpgradeError, "rollbackAvailable"> }
  | {
      type: "COPY_PROGRESS";
      at: string;
      table: string;
      rowsCopied: number;
      rowsTotal: number;
      rowsPerSecond: number;
    }
  | { type: "COPY_OK"; at: string }
  | { type: "COPY_FAILED"; at: string; error: Omit<UpgradeError, "rollbackAvailable"> }
  | { type: "VERIFY_OK"; at: string; report: Record<string, unknown> }
  | { type: "VERIFY_FAILED"; at: string; error: Omit<UpgradeError, "rollbackAvailable"> }
  | { type: "CUTOVER_OK"; at: string }
  | { type: "CUTOVER_FAILED"; at: string; error: Omit<UpgradeError, "rollbackAvailable"> }
  | { type: "WAKE_OK"; at: string }
  | { type: "WAKE_FAILED"; at: string; error: Omit<UpgradeError, "rollbackAvailable"> }
  | { type: "RESUME"; at: string }
  | { type: "RETRY"; at: string }
  | { type: "ROLLBACK_STARTED"; at: string }
  | { type: "ROLLBACK_OK"; at: string }
  | { type: "ROLLBACK_FAILED"; at: string; error: Omit<UpgradeError, "rollbackAvailable"> };

const NEXT: Partial<Record<UpgradePhase, UpgradePhase>> = {
  idle: "preflight",
  preflight: "backup",
  backup: "prepare",
  prepare: "copy",
  copy: "verify",
  verify: "cutover",
  cutover: "wake",
  wake: "done",
};

const RESUMABLE = new Set<UpgradePhase>(["copy", "verify"]);

export function createInitialState(): UpgradeState {
  return {
    phase: "idle",
    status: "idle",
    startedAt: null,
    updatedAt: null,
    error: null,
    progress: {
      phase: "idle",
      table: null,
      rowsCopied: 0,
      rowsTotal: 0,
      rowsPerSecond: 0,
      etaSeconds: null,
      percent: 0,
    },
    backup: null,
    resumeAvailable: false,
    rollbackAvailable: false,
    report: null,
  };
}

function withProgress(
  state: UpgradeState,
  event: Extract<UpgradeEvent, { type: "COPY_PROGRESS" }>,
): UpgradeProgress {
  const percent =
    event.rowsTotal <= 0
      ? 0
      : Math.min(100, Math.floor((event.rowsCopied / event.rowsTotal) * 100));
  const remaining = Math.max(0, event.rowsTotal - event.rowsCopied);
  return {
    phase: "copy",
    table: event.table,
    rowsCopied: event.rowsCopied,
    rowsTotal: event.rowsTotal,
    rowsPerSecond: event.rowsPerSecond,
    etaSeconds:
      event.rowsPerSecond > 0 && event.rowsTotal > 0
        ? Math.ceil(remaining / event.rowsPerSecond)
        : null,
    percent,
  };
}

function fail(
  state: UpgradeState,
  at: string,
  phase: UpgradePhase,
  error: Omit<UpgradeError, "rollbackAvailable">,
): UpgradeState {
  return {
    ...state,
    phase,
    status: "failed",
    updatedAt: at,
    error: { ...error, rollbackAvailable: Boolean(state.backup) },
    resumeAvailable: RESUMABLE.has(phase) && Boolean(state.backup),
    rollbackAvailable: Boolean(state.backup),
  };
}

/** Pure state transition. An invalid event leaves the state unchanged. */
export function reduce(state: UpgradeState, event: UpgradeEvent): UpgradeState {
  switch (event.type) {
    case "START":
      if (state.phase !== "idle" && state.phase !== "rolled_back") return state;
      return {
        ...createInitialState(),
        phase: "preflight",
        status: "running",
        startedAt: event.at,
        updatedAt: event.at,
        progress: { ...createInitialState().progress, phase: "preflight" },
      };
    case "PREFLIGHT_OK":
      if (state.phase !== "preflight") return state;
      return {
        ...state,
        phase: "backup",
        status: "running",
        updatedAt: event.at,
        progress: {
          ...state.progress,
          phase: "backup",
          rowsTotal: event.rowsTotal,
          percent: 0,
        },
      };
    case "PREFLIGHT_FAILED":
      if (state.phase !== "preflight") return state;
      return fail(state, event.at, "preflight", event.error);
    case "BACKUP_OK":
      if (state.phase !== "backup") return state;
      return {
        ...state,
        phase: "prepare",
        status: "running",
        updatedAt: event.at,
        backup: event.backup,
        rollbackAvailable: true,
        progress: { ...state.progress, phase: "prepare" },
      };
    case "BACKUP_FAILED":
      if (state.phase !== "backup") return state;
      return fail(state, event.at, "backup", event.error);
    case "PREPARE_OK":
      if (state.phase !== "prepare") return state;
      return {
        ...state,
        phase: "copy",
        status: "running",
        updatedAt: event.at,
        progress: { ...state.progress, phase: "copy" },
      };
    case "PREPARE_FAILED":
      if (state.phase !== "prepare") return state;
      return fail(state, event.at, "prepare", event.error);
    case "COPY_PROGRESS":
      if (state.phase !== "copy") return state;
      return {
        ...state,
        status: "running",
        updatedAt: event.at,
        progress: withProgress(state, event),
      };
    case "COPY_OK":
      if (state.phase !== "copy") return state;
      return {
        ...state,
        phase: "verify",
        status: "running",
        updatedAt: event.at,
        progress: { ...state.progress, phase: "verify", percent: 100, etaSeconds: 0 },
      };
    case "COPY_FAILED":
      if (state.phase !== "copy") return state;
      return fail(state, event.at, "copy", event.error);
    case "VERIFY_OK":
      if (state.phase !== "verify") return state;
      return {
        ...state,
        phase: "cutover",
        status: "running",
        updatedAt: event.at,
        report: event.report,
        progress: { ...state.progress, phase: "cutover" },
      };
    case "VERIFY_FAILED":
      if (state.phase !== "verify") return state;
      return {
        ...fail(state, event.at, "verify", event.error),
        resumeAvailable: Boolean(state.backup),
      };
    case "CUTOVER_OK":
      if (state.phase !== "cutover") return state;
      return {
        ...state,
        phase: "wake",
        status: "running",
        updatedAt: event.at,
        progress: { ...state.progress, phase: "wake" },
      };
    case "CUTOVER_FAILED":
      if (state.phase !== "cutover") return state;
      return fail(state, event.at, "cutover", event.error);
    case "WAKE_OK":
      if (state.phase !== "wake") return state;
      return {
        ...state,
        phase: "done",
        status: "completed",
        updatedAt: event.at,
        progress: { ...state.progress, phase: "done", percent: 100, etaSeconds: 0 },
        error: null,
        resumeAvailable: false,
        rollbackAvailable: Boolean(state.backup),
      };
    case "WAKE_FAILED":
      if (state.phase !== "wake") return state;
      return fail(state, event.at, "wake", event.error);
    case "RESUME":
      if (state.status !== "failed" || !state.resumeAvailable) return state;
      if (state.phase !== "copy" && state.phase !== "verify") return state;
      return {
        ...state,
        status: "running",
        updatedAt: event.at,
        error: null,
        resumeAvailable: false,
      };
    case "RETRY":
      if (state.status !== "failed" || !state.error?.retryable) return state;
      return { ...state, status: "running", updatedAt: event.at, error: null };
    case "ROLLBACK_STARTED":
      if (!state.rollbackAvailable) return state;
      return {
        ...state,
        phase: "rollback",
        status: "running",
        updatedAt: event.at,
        error: null,
        progress: { ...state.progress, phase: "rollback" },
      };
    case "ROLLBACK_OK":
      if (state.phase !== "rollback") return state;
      return {
        ...state,
        phase: "rolled_back",
        status: "rolled_back",
        updatedAt: event.at,
        error: null,
        resumeAvailable: false,
      };
    case "ROLLBACK_FAILED":
      if (state.phase !== "rollback") return state;
      return {
        ...state,
        status: "failed",
        updatedAt: event.at,
        error: { ...event.error, rollbackAvailable: false },
      };
    default:
      return state;
  }
}

export function nextPhase(phase: UpgradePhase): UpgradePhase | null {
  return NEXT[phase] ?? null;
}

export function isRunning(state: UpgradeState): boolean {
  return state.status === "running";
}
