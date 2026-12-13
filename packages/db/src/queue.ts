import { PgBoss, type Job } from "pg-boss";

export interface PennyJob<T> {
  name: string;
  data: T;
  idempotencyKey?: string;
  retryLimit?: number;
  retryDelaySeconds?: number;
  expireInSeconds?: number;
}

export interface JobQueue {
  start(): Promise<void>;
  stop(options?: { graceful?: boolean; timeoutMs?: number }): Promise<void>;
  send<T extends object>(job: PennyJob<T>): Promise<string | null>;
  work<T extends object>(
    name: string,
    handler: (job: { id: string; data: T }) => Promise<void>,
  ): Promise<string>;
}

/**
 * pg-boss is the default durable queue (ADR 0006). It uses the same PostgreSQL database as the
 * application; no Redis or second broker is required. The wrapper keeps the queue surface small and
 * makes the job contract explicit.
 */
export function createJobQueue(connectionString: string, options: { max?: number } = {}): JobQueue {
  const boss = new PgBoss({
    connectionString,
    max: options.max ?? 5,
    schema: "pgboss",
  });
  return {
    async start() {
      await boss.start();
    },
    async stop(stopOptions = {}) {
      await boss.stop({
        graceful: stopOptions.graceful ?? true,
        timeout: stopOptions.timeoutMs ?? 30_000,
      });
    },
    async send<T extends object>(job: PennyJob<T>) {
      return boss.send(job.name, job.data, {
        singletonKey: job.idempotencyKey,
        retryLimit: job.retryLimit,
        retryDelay: job.retryDelaySeconds,
        expireInSeconds: job.expireInSeconds,
      });
    },
    async work<T extends object>(
      name: string,
      handler: (job: { id: string; data: T }) => Promise<void>,
    ) {
      return boss.work<T>(name, { batchSize: 1 }, async (jobs: Job<T>[]) => {
        const job = jobs[0];
        if (job) await handler({ id: job.id, data: job.data });
      });
    },
  };
}
