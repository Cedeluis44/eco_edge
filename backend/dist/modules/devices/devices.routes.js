"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDevicesRouter = createDevicesRouter;
const client_1 = require("@prisma/client");
const express_1 = require("express");
const zod_1 = require("zod");
const response_mappers_1 = require("../../shared/utils/response-mappers");
const createDeviceSchema = zod_1.z.object({
    deviceCode: zod_1.z.string().min(1),
    name: zod_1.z.string().min(1),
    location: zod_1.z.string().min(1),
    deviceType: zod_1.z.nativeEnum(client_1.DeviceType).default(client_1.DeviceType.SIMULATOR),
    status: zod_1.z.nativeEnum(client_1.DeviceStatus).default(client_1.DeviceStatus.UNKNOWN)
});
const updateDeviceSchema = createDeviceSchema.partial().refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided"
});
const updateSensorConfigSchema = zod_1.z.object({
    minThreshold: zod_1.z.number().nullable().optional(),
    maxThreshold: zod_1.z.number().nullable().optional(),
    samplingIntervalSec: zod_1.z.number().int().positive().nullable().optional(),
    alertsEnabled: zod_1.z.boolean().optional()
}).refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided"
});
function createDevicesRouter({ prisma }) {
    const router = (0, express_1.Router)();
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
            items: devices.map(response_mappers_1.mapDevice)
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
        response.status(201).json((0, response_mappers_1.mapDevice)(device));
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
        response.json((0, response_mappers_1.mapDevice)(device));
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
        response.json((0, response_mappers_1.mapLastState)(state));
    });
    return router;
}
