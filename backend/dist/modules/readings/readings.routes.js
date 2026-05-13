"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createReadingsRouter = createReadingsRouter;
const client_1 = require("@prisma/client");
const express_1 = require("express");
const telemetry_1 = require("../../shared/schemas/telemetry");
const response_mappers_1 = require("../../shared/utils/response-mappers");
function getQueryString(value) {
    return typeof value === "string" && value.length > 0 ? value : undefined;
}
function createReadingsRouter({ prisma, telemetryService }) {
    const router = (0, express_1.Router)();
    router.get("/latest", async (_request, response) => {
        if (!prisma) {
            response.status(503).json({ message: "Database is not configured." });
            return;
        }
        const latest = await prisma.deviceLastState.findMany({
            include: {
                device: true
            },
            orderBy: {
                lastSeenAt: "desc"
            }
        });
        response.json({
            items: latest.map(response_mappers_1.mapLastState)
        });
    });
    router.get("/history", async (request, response) => {
        if (!prisma) {
            response.status(503).json({ message: "Database is not configured." });
            return;
        }
        const deviceCode = getQueryString(request.query.deviceCode) ?? getQueryString(request.query.deviceId);
        const metric = getQueryString(request.query.metric);
        const from = getQueryString(request.query.from);
        const to = getQueryString(request.query.to);
        const limitRaw = getQueryString(request.query.limit);
        const limit = limitRaw ? Math.min(Number.parseInt(limitRaw, 10) || 100, 20_000) : 100;
        const where = {
            device: deviceCode ? { deviceCode } : undefined,
            sensorType: metric ? { code: metric } : undefined,
            recordedAt: from || to
                ? {
                    gte: from ? new Date(from) : undefined,
                    lte: to ? new Date(to) : undefined
                }
                : undefined
        };
        const readings = await prisma.reading.findMany({
            where,
            include: {
                device: true,
                sensorType: true
            },
            orderBy: {
                recordedAt: "desc"
            },
            take: limit
        });
        response.json({
            items: readings.map(response_mappers_1.mapReading)
        });
    });
    router.get("/summary", async (request, response) => {
        if (!prisma) {
            response.status(503).json({ message: "Database is not configured." });
            return;
        }
        const deviceCode = getQueryString(request.query.deviceCode) ?? getQueryString(request.query.deviceId);
        const metric = getQueryString(request.query.metric);
        const from = getQueryString(request.query.from);
        const to = getQueryString(request.query.to);
        const readings = await prisma.reading.findMany({
            where: {
                device: deviceCode ? { deviceCode } : undefined,
                sensorType: metric ? { code: metric } : undefined,
                recordedAt: from || to
                    ? {
                        gte: from ? new Date(from) : undefined,
                        lte: to ? new Date(to) : undefined
                    }
                    : undefined
            },
            include: {
                device: true,
                sensorType: true
            },
            orderBy: {
                recordedAt: "asc"
            },
            take: 1000
        });
        const groups = new Map();
        for (const reading of readings) {
            const key = reading.recordedAt.toISOString().slice(0, 13);
            const bucket = groups.get(key) ?? {
                total: 0,
                count: 0,
                metric: reading.sensorType.code,
                deviceCode: reading.device.deviceCode
            };
            bucket.total += Number(reading.value);
            bucket.count += 1;
            groups.set(key, bucket);
        }
        response.json({
            items: Array.from(groups.entries()).map(([bucket, value]) => ({
                bucket,
                metric: value.metric,
                deviceCode: value.deviceCode,
                average: value.count === 0 ? null : value.total / value.count,
                samples: value.count
            }))
        });
    });
    router.post("/ingest", async (request, response) => {
        const parsed = telemetry_1.processedReadingPayloadSchema.safeParse(request.body);
        if (!parsed.success) {
            response.status(400).json({ message: parsed.error.flatten() });
            return;
        }
        const result = await telemetryService.ingestProcessedReading(parsed.data, client_1.ReadingSource.SIMULATED);
        if (!result) {
            response.status(503).json({ message: "Database is not configured." });
            return;
        }
        response.status(202).json({
            status: "accepted",
            ...result
        });
    });
    return router;
}
