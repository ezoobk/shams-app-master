import { getDefaultAppLogger } from '../../middleware/requestLogger';
import type { EnqueueReportJobInput, JobQueueDriver } from './jobQueueTypes';
import { isNonRetryableJobError, processReportJob } from './reportJobProcessor';

const MAX_IN_PROCESS_ATTEMPTS = 3;
const BASE_BACKOFF_MS = 250;

export class InProcessQueueDriver implements JobQueueDriver {
  readonly driverName = 'in_process' as const;
  private readonly inflight = new Set<Promise<void>>();
  private closed = false;

  async enqueueReportJob(input: EnqueueReportJobInput): Promise<void> {
    if (this.closed) {
      throw new Error('طابور المهام المحلي مغلق حالياً.');
    }
    const task = new Promise<void>((resolve) => {
      setImmediate(async () => {
        try {
          await this.runWithRetries(input);
        } catch (err) {
          getDefaultAppLogger().warn(
            { jobId: input.jobId, tenantId: input.tenantId, err: err instanceof Error ? err.message : 'failed' },
            'in_process_job_failed'
          );
        } finally {
          resolve();
        }
      });
    });

    this.inflight.add(task);
    void task.finally(() => {
      this.inflight.delete(task);
    });
  }

  private async runWithRetries(input: EnqueueReportJobInput): Promise<void> {
    for (let attempt = 1; attempt <= MAX_IN_PROCESS_ATTEMPTS; attempt += 1) {
      try {
        await processReportJob(input, {
          attemptNumber: attempt,
          maxAttempts: MAX_IN_PROCESS_ATTEMPTS,
        });
        return;
      } catch (err) {
        const terminal = isNonRetryableJobError(err) || attempt >= MAX_IN_PROCESS_ATTEMPTS;
        if (terminal) {
          throw err;
        }
        const delayMs = BASE_BACKOFF_MS * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }

  async flush(): Promise<void> {
    while (this.inflight.size > 0) {
      await Promise.all(Array.from(this.inflight));
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    await this.flush();
  }
}
