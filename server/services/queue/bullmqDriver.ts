import { Queue, Worker, type Job, type JobsOptions } from 'bullmq';
import IORedis from 'ioredis';
import { getDefaultAppLogger } from '../../middleware/requestLogger';
import type { EnqueueReportJobInput, JobQueueDriver } from './jobQueueTypes';
import { processReportJob } from './reportJobProcessor';

export const REPORT_QUEUE_NAME = 'shams-report-exports';

export const REPORT_BULLMQ_DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 2000,
  },
  removeOnComplete: 100,
  removeOnFail: 200,
};

export interface BullMqDriverOptions {
  redisUrl: string;
  concurrency?: number;
  startWorker?: boolean;
  lazyConnect?: boolean;
  onTransientError?: (msg: string) => void;
}

export class BullMqQueueDriver implements JobQueueDriver {
  readonly driverName = 'bullmq' as const;
  readonly defaultJobOptions: JobsOptions = REPORT_BULLMQ_DEFAULT_JOB_OPTIONS;
  private readonly queueClient: IORedis;
  private readonly workerClient: IORedis | null;
  private readonly queue: Queue<EnqueueReportJobInput, void, string>;
  private readonly worker: Worker<EnqueueReportJobInput, void, string> | null;
  private closed = false;

  constructor(options: BullMqDriverOptions) {
    const logger = getDefaultAppLogger();
    const safeErrorLog = (scope: string, err: unknown): void => {
      const msg = err instanceof Error ? err.message : 'redis_connection_error';
      if (options.onTransientError) {
        options.onTransientError(`${scope}: ${msg}`);
        return;
      }
      logger.warn({ scope, errCode: msg.slice(0, 80) }, 'bullmq_redis_event');
    };

    const lazy = options.lazyConnect ?? false;
    this.queueClient = new IORedis(options.redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: lazy,
    });
    this.queueClient.on('error', (err) => safeErrorLog('queue_redis', err));

    this.queue = new Queue<EnqueueReportJobInput, void, string>(REPORT_QUEUE_NAME, {
      connection: this.queueClient,
      defaultJobOptions: this.defaultJobOptions,
    });
    this.queue.on('error', (err) => safeErrorLog('queue', err));

    if (options.startWorker === false) {
      this.workerClient = null;
      this.worker = null;
      return;
    }

    this.workerClient = new IORedis(options.redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: lazy,
    });
    this.workerClient.on('error', (err) => safeErrorLog('worker_redis', err));

    const maxAttempts = this.defaultJobOptions.attempts ?? 3;
    this.worker = new Worker<EnqueueReportJobInput, void, string>(
      REPORT_QUEUE_NAME,
      async (job: Job<EnqueueReportJobInput, void, string>) => {
        const attemptNumber = (job.attemptsMade ?? 0) + 1;
        await processReportJob(job.data, {
          attemptNumber,
          maxAttempts,
        });
      },
      {
        connection: this.workerClient,
        concurrency: options.concurrency ?? 2,
      }
    );
    this.worker.on('error', (err) => safeErrorLog('worker', err));
  }

  async enqueueReportJob(input: EnqueueReportJobInput): Promise<void> {
    if (this.closed) {
      throw new Error('طابور المهام قيد الإغلاق ولا يقبل مهام جديدة حالياً.');
    }
    await this.queue.add('report.export', input, {
      jobId: input.jobId,
    });
  }

  async flush(): Promise<void> {
    await this.queue.waitUntilReady().catch(() => undefined);
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    if (this.worker) {
      await this.worker.close().catch(() => undefined);
    }
    await this.queue.close().catch(() => undefined);
    if (this.workerClient) {
      await this.workerClient.quit().catch(() => this.workerClient?.disconnect());
    }
    await this.queueClient.quit().catch(() => this.queueClient.disconnect());
  }
}
