import { AlertSeverity, AlertType, DeviceStatus, Prisma, PrismaClient } from "@prisma/client";
import { Router } from "express";
import { Server as SocketIOServer } from "socket.io";
import { z } from "zod";

import { mapAlert } from "../../shared/utils/response-mappers";

type AlertsRouterOptions = {
  prisma: PrismaClient | null;
  io: SocketIOServer;
};

const triggerAlertSchema = z.object({
  deviceCode: z.string().min(1),
  metric: z.string().min(1).optional(),
  severity: z.nativeEnum(AlertSeverity).default(AlertSeverity.CRITICAL),
  alertType: z.nativeEnum(AlertType).default(AlertType.SYSTEM),
  message: z.string().min(1)
});

function getQueryString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function createAlertsRouter({ prisma, io }: AlertsRouterOptions): Router {
  const router = Router();

  router.get("/anomalies/realtime", async (request, response) => {
    if (!prisma) {
      response.status(503).json({ message: "Database is not configured." });
      return;
    }

    const deviceCode = getQueryString(request.query.deviceCode) ?? getQueryString(request.query.deviceId);
    const limitRaw = getQueryString(request.query.limit);
    const limit = limitRaw ? Math.min(Number.parseInt(limitRaw, 10) || 100, 500) : 100;

    const anomalies = await prisma.alert.findMany({
      where: {
        device: {
          deviceCode: deviceCode,
          deviceType: "RASPBERRY_PI"
        },
        alertType: AlertType.ANOMALY
      },
      include: {
        device: true,
        sensorType: true,
        reading: true
      },
      orderBy: {
        createdAt: "desc"
      },
      take: limit
    });

    response.json({
      items: anomalies.map(mapAlert)
    });
  });

  router.get("/", async (request, response) => {
    if (!prisma) {
      response.status(503).json({ message: "Database is not configured." });
      return;
    }

    const deviceCode = getQueryString(request.query.deviceCode) ?? getQueryString(request.query.deviceId);
    const activeOnly = getQueryString(request.query.active) === "true";
    const limitRaw = getQueryString(request.query.limit);
    const limit = limitRaw ? Math.min(Number.parseInt(limitRaw, 10) || 100, 500) : 100;

    const where: Prisma.AlertWhereInput = {
      device: deviceCode ? { deviceCode } : undefined,
      isActive: activeOnly ? true : undefined
    };

    const alerts = await prisma.alert.findMany({
      where,
      include: {
        device: true,
        sensorType: true,
        reading: true
      },
      orderBy: {
        createdAt: "desc"
      },
      take: limit
    });

    response.json({
      items: alerts.map(mapAlert)
    });
  });

  router.get("/active", async (_request, response) => {
    if (!prisma) {
      response.status(503).json({ message: "Database is not configured." });
      return;
    }

    const alerts = await prisma.alert.findMany({
      where: {
        isActive: true
      },
      include: {
        device: true,
        sensorType: true,
        reading: true
      },
      orderBy: {
        createdAt: "desc"
      },
      take: 100
    });

    response.json({
      items: alerts.map(mapAlert)
    });
  });

  router.post("/trigger", async (request, response) => {
    if (!prisma) {
      response.status(503).json({ message: "Database is not configured." });
      return;
    }

    const parsed = triggerAlertSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ message: parsed.error.flatten() });
      return;
    }

    const { deviceCode, metric, severity, alertType, message } = parsed.data;

    const device = await prisma.device.findUnique({
      where: { deviceCode }
    });

    if (!device) {
      response.status(404).json({ message: "Device not found." });
      return;
    }

    const sensorType = metric
      ? await prisma.sensorType.findUnique({
          where: { code: metric }
        })
      : null;

    const existing = await prisma.alert.findFirst({
      where: {
        deviceId: device.id,
        sensorTypeId: sensorType?.id ?? null,
        alertType,
        message,
        isActive: true
      },
      include: {
        device: true,
        sensorType: true,
        reading: true
      }
    });

    const alert = existing
      ? existing
      : await prisma.alert.create({
          data: {
            deviceId: device.id,
            sensorTypeId: sensorType?.id,
            severity,
            alertType,
            message,
            isActive: true
          },
          include: {
            device: true,
            sensorType: true,
            reading: true
          }
        });

    await prisma.device.update({
      where: { id: device.id },
      data: { status: DeviceStatus.DEGRADED }
    });

    await prisma.deviceLastState.upsert({
      where: { deviceId: device.id },
      update: {
        status: DeviceStatus.DEGRADED,
        lastSeenAt: new Date()
      },
      create: {
        deviceId: device.id,
        status: DeviceStatus.DEGRADED,
        lastSeenAt: new Date()
      }
    });

    const mapped = mapAlert(alert);

    io.emit("alert:new", {
      topic: "ecoedge/manual/alert",
      payload: {
        deviceId: deviceCode,
        location: device.location,
        timestamp: new Date().toISOString(),
        alerts: [
          {
            metric,
            type: alertType,
            severity,
            message
          }
        ]
      }
    });

    response.status(existing ? 200 : 201).json(mapped);
  });

  return router;
}