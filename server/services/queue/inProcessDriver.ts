import { getDefaultAppLogger } from '../../middleware/requestLogger';
import { NotificationValidationError } from '../notifications/notificationCrypto';
import { processNotificationJob } from '../notifications/notificationDispatcher';
import type {
  EnqueueNotificationJobInput,
  EnqueueReportJobInput,
  JobQueueDriver,
} from './jobQueueTypes';
import { isNonRetryableJobError, processReportJob } from './reportJobProcessor';

const MAX_IN_PROCESS_ATTEMPTS = 3;
const BASE_BACKOFF_MS = 250;

export class InProcessQueueDriver implements JobQueueDriver {
  readonly driverName = 'in_process' as const;
  private readonly inflight = new Set<Promise<void>>();
  private closed = false;

  async enqueueReportJob(input: EnqueueReportJobInput): Promise<void> {
    this.scheduleTask(
      input.jobId,
      input.tenantId,
      'in_process_job_failed',
      async (attemptNumber) => {
        await processReportJob(input, {
          attemptNumber,
          maxAttempts: MAX_IN_PROCESS_ATTEMPTS,
        });
      },
      isNonRetryableJobError
    );
  }

  async enqueueNotificationJob(input: EnqueueNotificationJobInput): Promise<void> {
    this.scheduleTask(
      input.logId,
      input.tenantId,
      'in_process_notification_failed',
      async (attemptNumber) => {
        await processNotificationJob(input, {
          attemptNumber,
          maxAttempts: MAX_IN_PROCESS_ATTEMPTS,
        });
      },
      (err) => err instanceof NotificationValidationError
    );
  }

  private scheduleTask(
    taskId: string,
    tenantId: string,
    logEvent: string,
    runner: (attemptNumber: number) => Promise<void>,
    isTerminalError: (err: unknown) => boolean
  ): void {
    if (this.closed) {
      throw new Error('طابور المهام المحلي مغلق حالياً.');
    }

    const task = new Promise<void>((resolve) => {
      setImmediate(async () => {
        try {
          for (let attempt = 1; attempt <= MAX_IN_PROCESS_ATTEMPTS; attempt += 1) {
            try {
              await runner(attempt);
              return;
            } catch (err) {
              if (isTerminalError(err) || attempt >= MAX_IN_PROCESS_ATTEMPTS) {
                throw err;
              }
              const delayMs = BASE_BACKOFF_MS * Math.pow(2, attempt - 1);
              await new Promise((r) => setTimeout(r, delayMs));
            }
          }
        } catch (err) {
          getDefaultAppLogger().warn(
            { taskId, tenantId, err: err instanceof Error ? err.message : 'failed' },
            logEvent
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
