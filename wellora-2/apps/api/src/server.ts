import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { closeBackgroundQueues, initBackgroundQueues } from "./lib/queue.js";

async function startServer() {
  initBackgroundQueues();

  const app = createApp();
  const server = app.listen(env.PORT, "0.0.0.0", () => {
    logger.info({ port: env.PORT, host: "0.0.0.0" }, "Wellora 2.0 API listening");
  });

  prisma
    .$connect()
    .then(() => {
      logger.info("PostgreSQL connection established");
    })
    .catch((err) => {
      logger.error({ err }, "Initial PostgreSQL connection failed");
    });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down API server");
    server.close(async () => {
      await closeBackgroundQueues();
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

startServer().catch(async (err) => {
  logger.error({ err }, "Failed to start Wellora 2.0 API");
  await closeBackgroundQueues();
  await prisma.$disconnect();
  process.exit(1);
});
