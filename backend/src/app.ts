import cors from "cors";
import express, { Express } from "express";
import { PrismaClient } from "@prisma/client";
import { Server as SocketIOServer } from "socket.io";

import { createAlertsRouter } from "./modules/alerts/alerts.routes";
import { createDevicesRouter } from "./modules/devices/devices.routes";
import { createReadingsRouter } from "./modules/readings/readings.routes";
import { TelemetryService } from "./modules/readings/readings.service";
import { Env } from "./shared/env/config";
import { MQTTManager } from "./modules/mqtt/mqtt-client";

type AppOptions = {
  env: Env;
  mqttManager: MQTTManager;
  prisma: PrismaClient | null;
  telemetryService: TelemetryService;
  io: SocketIOServer;
};

export function createApp({ env, mqttManager, prisma, telemetryService, io }: AppOptions): Express {
  const app = express();

  app.use(
    cors({
      origin: env.clientOrigins
    })
  );
  app.use(express.json());

  app.get("/api/health", (_request, response) => {
    response.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      services: {
        api: "ready",
        database: prisma ? "configured" : "missing-env",
        mqtt: mqttManager.getState()
      }
    });
  });

  app.use("/api/devices", createDevicesRouter({ prisma }));
  app.use("/api/readings", createReadingsRouter({ prisma, telemetryService }));
  app.use("/api/alerts", createAlertsRouter({ prisma, io }));

  return app;
}