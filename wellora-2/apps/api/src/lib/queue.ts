import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { env } from "../config/env.js";
import { logger } from "./logger.js";
import { prisma } from "./prisma.js";

export interface WelloraJobPayload {
  type: "MILESTONE_NOTIFICATION" | "WEEKLY_DIGEST";
  userId: string;
  title: string;
  message: string;
}

let connection: Redis | null = null;
let welloraQueue: Queue<WelloraJobPayload> | null = null;
let welloraWorker: Worker<WelloraJobPayload> | null = null;

export function initBackgroundQueues() {
  if (env.NODE_ENV === "test" || !env.REDIS_URL.trim()) {
    return;
  }

  try {
    connection = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
      retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 2000)),
    });

    connection.on("error", (err: Error) => {
      logger.warn({ err: err.message }, "Redis connection warning (BullMQ optional)");
    });

    welloraQueue = new Queue<WelloraJobPayload>("wellora-jobs", {
      connection,
    });
    welloraQueue.on("error", (err: Error) => {
      logger.warn({ err: err.message }, "BullMQ queue warning (optional)");
    });

    welloraWorker = new Worker<WelloraJobPayload>(
      "wellora-jobs",
      async (job) => {
        if (job.data.type === "MILESTONE_NOTIFICATION" || job.data.type === "WEEKLY_DIGEST") {
          await prisma.notification.create({
            data: {
              userId: job.data.userId,
              title: job.data.title,
              message: job.data.message,
              type: job.data.type,
            },
          });
        }
      },
      { connection }
    );

    welloraWorker.on("error", (err: Error) => {
      logger.warn({ err: err.message }, "BullMQ worker warning (optional)");
    });

    welloraWorker.on("failed", (job, err) => {
      logger.error({ jobId: job?.id, err }, "BullMQ job failed");
    });

    logger.info("BullMQ background queue initialized");
  } catch (err) {
    logger.warn({ err }, "BullMQ initialization skipped");
  }
}

export async function enqueueBackgroundJob(payload: WelloraJobPayload) {
  if (!welloraQueue) {
    return false;
  }
  try {
    await welloraQueue.add(payload.type, payload, {
      removeOnComplete: 50,
      removeOnFail: 50,
    });
    return true;
  } catch {
    return false;
  }
}

export async function closeBackgroundQueues() {
  await welloraWorker?.close();
  await welloraQueue?.close();
  await connection?.quit().catch(() => {});
}
