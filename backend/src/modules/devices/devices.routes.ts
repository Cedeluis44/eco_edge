import { DeviceStatus, DeviceType, PrismaClient } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";

import { mapDevice, mapLastState } from "../../shared/utils/response-mappers";

const createDeviceSchema = z.object({
  deviceCode: z.string().min(1),
  name: z.string().min(1),
  location: z.string().min(1),
  deviceType: z.nativeEnum(DeviceType).default(DeviceType.SIMULATOR),
  status: z.nativeEnum(DeviceStatus).default(DeviceStatus.UNKNOWN)
});

const updateDeviceSchema = createDeviceSchema.partial().refine((value) => Object.keys(value).length > 0, {
  message: "At least one field must be provided"
});

const updateSensorConfigSchema = z.object({
  minThreshold: z.number().nullable().optional(),
  maxThreshold: z.number().nullable().optional(),
  samplingIntervalSec: z.number().int().positive().nullable().optional(),
  alertsEnabled: z.boolean().optional()
}).refine((value) => Object.keys(value).length > 0, {
  message: "At least one field must be provided"
});

type DevicesRouterOptions = {
  prisma: PrismaClient | null;
};

export function createDevicesRouter({ prisma }: DevicesRouterOptions): Router {
  const router = Router();

  router.get("/", async (_request, response) => {
    if (!prisma) {
      response.status(503).json({ message: "Database is not configured." });
      return;
    }

    const devices = await prisma.device.findMany({
      include: {
        lastState: true,
        sensorConfigs: {
          include: {
            sensorType: true
          }
        }
      },
      orderBy: {
        createdAt: "desc"
      }
    });

    response.json({
      items: devices.map(mapDevice)
    });
  });

  router.post("/", async (request, response) => {
    if (!prisma) {
      response.status(503).json({ message: "Database is not configured." });
      return;
    }

    const parsed = createDeviceSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ message: parsed.error.flatten() });
      return;
    }

    const device = await prisma.device.create({
      data: parsed.data,
      include: {
        lastState: true,
        sensorConfigs: {
          include: { sensorType: true }
        }
      }
    });

    response.status(201).json(mapDevice(device));
  });

  router.patch("/:id", async (request, response) => {
    if (!prisma) {
      response.status(503).json({ message: "Database is not configured." });
      return;
    }

    const parsed = updateDeviceSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ message: parsed.error.flatten() });
      return;
    }

    const device = await prisma.device.update({
      where: { id: request.params.id },
      data: parsed.data,
      include: {
        lastState: true,
        sensorConfigs: {
          include: { sensorType: true }
        }
      }
    });

    response.json(mapDevice(device));
  });

  router.patch("/:id/sensor-configs/:configId", async (request, response) => {
    if (!prisma) {
      response.status(503).json({ message: "Database is not configured." });
      return;
    }

    const parsed = updateSensorConfigSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ message: parsed.error.flatten() });
      return;
    }

    const existingConfig = await prisma.deviceSensorConfig.findFirst({
      where: {
        id: request.params.configId,
        deviceId: request.params.id
      },
      include: {
        sensorType: true
      }
    });

    if (!existingConfig) {
      response.status(404).json({ message: "Sensor configuration not found." });
      return;
    }

    const updatedConfig = await prisma.deviceSensorConfig.update({
      where: {
        id: request.params.configId
      },
      data: parsed.data,
      include: {
        sensorType: true
      }
    });

    response.json({
      id: updatedConfig.id,
      sensorType: {
        id: updatedConfig.sensorType.id,
        code: updatedConfig.sensorType.code,
        name: updatedConfig.sensorType.name,
        unit: updatedConfig.sensorType.unit
      },
      minThreshold: updatedConfig.minThreshold === null ? null : Number(updatedConfig.minThreshold),
      maxThreshold: updatedConfig.maxThreshold === null ? null : Number(updatedConfig.maxThreshold),
      samplingIntervalSec: updatedConfig.samplingIntervalSec,
      alertsEnabled: updatedConfig.alertsEnabled,
      createdAt: updatedConfig.createdAt.toISOString(),
      updatedAt: updatedConfig.updatedAt.toISOString()
    });
  });

  router.get("/:id/state", async (request, response) => {
    if (!prisma) {
      response.status(503).json({ message: "Database is not configured." });
      return;
    }

    const state = await prisma.deviceLastState.findUnique({
      where: {
        deviceId: request.params.id
      },
      include: {
        device: true
      }
    });

    if (!state) {
      response.status(404).json({ message: "Device state not found." });
      return;
    }

    response.json(mapLastState(state));
  });

  return router;
}