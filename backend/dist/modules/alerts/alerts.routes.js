"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAlertsRouter = createAlertsRouter;
const client_1 = require("@prisma/client");
const express_1 = require("express");
const zod_1 = require("zod");
const response_mappers_1 = require("../../shared/utils/response-mappers");
const triggerAlertSchema = zod_1.z.object({
    deviceCode: zod_1.z.string().min(1),
    metric: zod_1.z.string().min(1).optional(),
    severity: zod_1.z.nativeEnum(client_1.AlertSeverity).default(client_1.AlertSeverity.CRITICAL),
    alertType: zod_1.z.nativeEnum(client_1.AlertType).default(client_1.AlertType.SYSTEM),
    message: zod_1.z.string().min(1)
});
function getQueryString(value) {
    return typeof value === "string" && value.length > 0 ? value : undefined;
}
function createAlertsRouter({ prisma, io }) {
    const router = (0, express_1.Router)();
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
                alertType: client_1.AlertType.ANOMALY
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
            items: anomalies.map(response_mappers_1.mapAlert)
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
        const where = {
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
            items: alerts.map(response_mappers_1.mapAlert)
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
            items: alerts.map(response_mappers_1.mapAlert)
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
            data: { status: client_1.DeviceStatus.DEGRADED }
        });
        await prisma.deviceLastState.upsert({
            where: { deviceId: device.id },
            update: {
                status: client_1.DeviceStatus.DEGRADED,
                lastSeenAt: new Date()
            },
            create: {
                deviceId: device.id,
                status: client_1.DeviceStatus.DEGRADED,
                lastSeenAt: new Date()
            }
        });
        const mapped = (0, response_mappers_1.mapAlert)(alert);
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
