import { createServer } from "http";

import { createApp } from "./app";
import { MQTTManager } from "./modules/mqtt/mqtt-client";
import { TelemetryService } from "./modules/readings/readings.service";
import { createSocketServer } from "./modules/realtime/socket-server";
import { disconnectPrisma, getPrismaClient } from "./shared/db/prisma";
import { env } from "./shared/env/config";
import { logger } from "./shared/logger/logger";

async function main(): Promise<void> {
  const prisma = getPrismaClient(env.databaseUrl);
  const telemetryService = new TelemetryService(prisma);
  const placeholderServer = createServer();
  const io = createSocketServer(placeholderServer, env.clientOrigins);
  const mqttManager = new MQTTManager({ env, io, telemetryService });
  const app = createApp({ env, mqttManager, prisma, telemetryService, io });
  const server = createServer(app);

  io.attach(server, {
    cors: {
      origin: env.clientOrigins,
      methods: ["GET", "POST"]
    }
  });

  mqttManager.start();

  server.listen(env.port, () => {
    logger.info(`EcoEdge backend listening on port ${env.port}`);
  });

  const shutdown = async (): Promise<void> => {
    logger.warn("Shutting down EcoEdge backend");
    await mqttManager.stop();
    await disconnectPrisma();
    io.close();
    server.close(() => {
      process.exit(0);
    });
  };

  process.on("SIGINT", () => {
    void shutdown();
  });

  process.on("SIGTERM", () => {
    void shutdown();
  });
}

void main();