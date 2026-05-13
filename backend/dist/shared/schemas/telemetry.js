"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.statusEventPayloadSchema = exports.alertEventPayloadSchema = exports.processedReadingPayloadSchema = exports.processedAlertSchema = void 0;
const client_1 = require("@prisma/client");
const zod_1 = require("zod");
const finiteNumberSchema = zod_1.z.number().finite();
exports.processedAlertSchema = zod_1.z.object({
    metric: zod_1.z.string().min(1).optional(),
    type: zod_1.z.nativeEnum(client_1.AlertType).catch(client_1.AlertType.THRESHOLD),
    severity: zod_1.z.nativeEnum(client_1.AlertSeverity).catch(client_1.AlertSeverity.MEDIUM),
    message: zod_1.z.string().min(1)
});
exports.processedReadingPayloadSchema = zod_1.z.object({
    deviceId: zod_1.z.string().min(1),
    location: zod_1.z.string().min(1).default("Unknown location"),
    deviceType: zod_1.z.nativeEnum(client_1.DeviceType).optional(),
    timestamp: zod_1.z.string().datetime(),
    metrics: zod_1.z.record(zod_1.z.string(), finiteNumberSchema),
    aggregates: zod_1.z.record(zod_1.z.string(), finiteNumberSchema).optional(),
    alerts: zod_1.z.array(exports.processedAlertSchema).default([])
});
exports.alertEventPayloadSchema = zod_1.z.object({
    deviceId: zod_1.z.string().min(1),
    location: zod_1.z.string().min(1).default("Unknown location"),
    deviceType: zod_1.z.nativeEnum(client_1.DeviceType).optional(),
    timestamp: zod_1.z.string().datetime(),
    alerts: zod_1.z.array(exports.processedAlertSchema).min(1)
});
exports.statusEventPayloadSchema = zod_1.z.object({
    deviceId: zod_1.z.string().min(1),
    location: zod_1.z.string().min(1).default("Unknown location"),
    deviceType: zod_1.z.nativeEnum(client_1.DeviceType).optional(),
    timestamp: zod_1.z.string().datetime(),
    status: zod_1.z.nativeEnum(client_1.DeviceStatus).catch(client_1.DeviceStatus.UNKNOWN)
});
