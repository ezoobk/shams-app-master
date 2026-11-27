import { BullMqQueueDriver } from './bullmqDriver';
import { InProcessQueueDriver } from './inProcessDriver';
import type {
  EnqueueNotificationJobInput,
  EnqueueReportJobInput,
  JobQueueDriver,
  JobQueueDriverName,
} from './jobQueueTypes';

let activeDriver: JobQueueDriver | null = null;
let activeRedisUrlSignature = '';

function resolveDriver(): JobQueueDriver {
  const redisUrl = process.env.REDIS_URL?.trim() ?? '';
  if (activeDriver && activeRedisUrlSignature === redisUrl) {
    return activeDriver;
  }
  activeRedisUrlSignature = redisUrl;
  activeDriver = redisUrl
    ? new BullMqQueueDriver({ redisUrl })
    : new InProcessQueueDriver();
  return activeDriver;
}

export function getActiveQueueDriverName(): JobQueueDriverName {
  return resolveDriver().driverName;
}

export async function enqueueReportJob(input: EnqueueReportJobInput): Promise<void> {
  await resolveDriver().enqueueReportJob(input);
}

export async function enqueueNotificationJob(input: EnqueueNotificationJobInput): Promise<void> {
  await resolveDriver().enqueueNotificationJob(input);
}

export async function flushReportQueueForTest(): Promise<void> {
  if (!activeDriver) return;
  await activeDriver.flush();
}

export async function closeReportQueue(): Promise<void> {
  if (!activeDriver) return;
  const driverToClose = activeDriver;
  activeDriver = null;
  activeRedisUrlSignature = '';
  await driverToClose.close();
}

export function setReportQueueDriverForTest(driver: JobQueueDriver | null): void {
  activeDriver = driver;
  activeRedisUrlSignature = process.env.REDIS_URL?.trim() ?? '';
}
