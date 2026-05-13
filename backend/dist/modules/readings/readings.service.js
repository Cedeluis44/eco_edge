"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TelemetryService = void 0;
const client_1 = require("@prisma/client");
const SENSOR_DEFINITIONS = {
    temperature: { name: "Temperature", unit: "C" },
    humidity: { name: "Humidity", unit: "%" },
    light: { name: "Light Intensity", unit: "lux" },
    airQuality: { name: "Air Quality", unit: "ppm" }
};
class TelemetryService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    isConfigured() {
        return this.prisma !== null;
    }
    async ingestProcessedReading(payload, source) {
        if (!this.prisma) {
            return null;
        }
        return this.prisma.$transaction(async (tx) => {
            const device = await this.upsertDevice(tx, {
                deviceCode: payload.deviceId,
                location: payload.location,
                deviceType: payload.deviceType ?? this.inferDeviceType(source)
            });
            const recordedAt = new Date(payload.timestamp);
            const anomalyMetrics = new Set(payload.alerts
                .filter((alert) => alert.type === client_1.AlertType.ANOMALY && typeof alert.metric === "string")
                .map((alert) => alert.metric));
            const readingIdsByMetric = new Map();
            const sensorTypeIdsByMetric = new Map();
            let readingsCreated = 0;
            for (const [metric, value] of Object.entries(payload.metrics)) {
                const sensorType = await this.ensureSensorType(tx, metric);
                sensorTypeIdsByMetric.set(metric, sensorType.id);
                const reading = await tx.reading.create({
                    data: {
                        deviceId: device.id,
                        sensorTypeId: sensorType.id,
                        value,
                        isAnomaly: anomalyMetrics.has(metric),
                        source,
                        recordedAt
                    }
                });
                readingsCreated += 1;
                readingIdsByMetric.set(metric, reading.id);
            }
            await tx.deviceLastState.upsert({
                where: {
                    deviceId: device.id
                },
                update: {
                    lastSeenAt: recordedAt,
                    temperature: payload.metrics.temperature,
                    humidity: payload.metrics.humidity,
                    light: payload.metrics.light,
                    airQuality: payload.metrics.airQuality,
                    status: client_1.DeviceStatus.ONLINE
                },
                create: {
                    deviceId: device.id,
                    lastSeenAt: recordedAt,
                    temperature: payload.metrics.temperature,
                    humidity: payload.metrics.humidity,
                    light: payload.metrics.light,
                    airQuality: payload.metrics.airQuality,
                    status: client_1.DeviceStatus.ONLINE
                }
            });
            let alertsCreated = 0;
            const activeAlerts = [];
            for (const alert of payload.alerts) {
                const sensorType = alert.metric ? await this.ensureSensorType(tx, alert.metric) : null;
                activeAlerts.push({
                    sensorTypeId: sensorType?.id ?? null,
                    readingId: alert.metric ? readingIdsByMetric.get(alert.metric) ?? null : null,
                    severity: alert.severity,
                    alertType: alert.type,
                    message: alert.message
                });
            }
            const thresholdAlerts = await this.deriveThresholdAlerts(tx, {
                deviceId: device.id,
                metrics: payload.metrics,
                readingIdsByMetric,
                sensorTypeIdsByMetric,
                location: device.location
            });
            activeAlerts.push(...thresholdAlerts);
            const dedupedActiveAlerts = this.dedupeActiveAlerts(activeAlerts);
            const effectiveStatus = dedupedActiveAlerts.length > 0 ? client_1.DeviceStatus.DEGRADED : client_1.DeviceStatus.ONLINE;
            await tx.device.update({
                where: { id: device.id },
                data: { status: effectiveStatus }
            });
            await tx.deviceLastState.upsert({
                where: {
                    deviceId: device.id
                },
                update: {
                    lastSeenAt: recordedAt,
                    temperature: payload.metrics.temperature,
                    humidity: payload.metrics.humidity,
                    light: payload.metrics.light,
                    airQuality: payload.metrics.airQuality,
                    status: effectiveStatus
                },
                create: {
                    deviceId: device.id,
                    lastSeenAt: recordedAt,
                    temperature: payload.metrics.temperature,
                    humidity: payload.metrics.humidity,
                    light: payload.metrics.light,
                    airQuality: payload.metrics.airQuality,
                    status: effectiveStatus
                }
            });
            const sensorTypeIdsForPayload = await Promise.all(Object.keys(payload.metrics).map(async (metric) => (await this.ensureSensorType(tx, metric)).id));
            alertsCreated = await this.syncActiveAlerts(tx, {
                deviceId: device.id,
                metricSensorTypeIds: sensorTypeIdsForPayload,
                activeAlerts: dedupedActiveAlerts,
                observedAt: recordedAt
            });
            return {
                deviceId: device.id,
                readingsCreated,
                alertsCreated
            };
        });
    }
    async ingestAlertEvent(payload) {
        if (!this.prisma) {
            return null;
        }
        return this.prisma.$transaction(async (tx) => {
            const device = await this.upsertDevice(tx, {
                deviceCode: payload.deviceId,
                location: payload.location,
                deviceType: payload.deviceType ?? client_1.DeviceType.SIMULATOR
            });
            const createdAt = new Date(payload.timestamp);
            let alertsCreated = 0;
            const activeAlerts = [];
            for (const alert of payload.alerts) {
                const sensorType = alert.metric ? await this.ensureSensorType(tx, alert.metric) : null;
                activeAlerts.push({
                    sensorTypeId: sensorType?.id ?? null,
                    severity: alert.severity,
                    alertType: alert.type,
                    message: alert.message
                });
            }
            const sensorTypeIdsForPayload = activeAlerts
                .map((alert) => alert.sensorTypeId)
                .filter((value) => value !== null);
            alertsCreated = await this.syncActiveAlerts(tx, {
                deviceId: device.id,
                metricSensorTypeIds: sensorTypeIdsForPayload,
                activeAlerts,
                observedAt: createdAt
            });
            await tx.deviceLastState.upsert({
                where: { deviceId: device.id },
                update: {
                    lastSeenAt: createdAt,
                    status: client_1.DeviceStatus.DEGRADED
                },
                create: {
                    deviceId: device.id,
                    lastSeenAt: createdAt,
                    status: client_1.DeviceStatus.DEGRADED
                }
            });
            return {
                deviceId: device.id,
                readingsCreated: 0,
                alertsCreated
            };
        });
    }
    async ingestStatusEvent(payload) {
        if (!this.prisma) {
            return;
        }
        await this.prisma.$transaction(async (tx) => {
            const device = await this.upsertDevice(tx, {
                deviceCode: payload.deviceId,
                location: payload.location,
                deviceType: payload.deviceType ?? client_1.DeviceType.SIMULATOR
            });
            const seenAt = new Date(payload.timestamp);
            await tx.device.update({
                where: { id: device.id },
                data: { status: payload.status }
            });
            await tx.deviceLastState.upsert({
                where: { deviceId: device.id },
                update: {
                    lastSeenAt: seenAt,
                    status: payload.status
                },
                create: {
                    deviceId: device.id,
                    lastSeenAt: seenAt,
                    status: payload.status
                }
            });
        });
    }
    inferDeviceType(source) {
        if (source === client_1.ReadingSource.SIMULATED) {
            return client_1.DeviceType.SIMULATOR;
        }
        return client_1.DeviceType.RASPBERRY_PI;
    }
    async syncActiveAlerts(tx, input) {
        const observedAt = input.observedAt ?? new Date();
        const relevantSensorTypeIds = [...new Set(input.metricSensorTypeIds)];
        const existingAlerts = await tx.alert.findMany({
            where: {
                deviceId: input.deviceId,
                isActive: true,
                OR: [
                    relevantSensorTypeIds.length > 0
                        ? {
                            sensorTypeId: {
                                in: relevantSensorTypeIds
                            }
                        }
                        : undefined,
                    input.activeAlerts?.some((alert) => alert.sensorTypeId === null)
                        ? {
                            sensorTypeId: null
                        }
                        : undefined
                ].filter(Boolean)
            },
            orderBy: {
                createdAt: "desc"
            }
        });
        const groupedExisting = new Map();
        for (const alert of existingAlerts) {
            const key = this.alertKey({
                sensorTypeId: alert.sensorTypeId,
                alertType: alert.alertType,
                message: alert.message
            });
            const current = groupedExisting.get(key) ?? [];
            current.push(alert);
            groupedExisting.set(key, current);
        }
        const requestedAlerts = input.activeAlerts ?? [];
        const requestedKeys = new Set(requestedAlerts.map((alert) => this.alertKey({
            sensorTypeId: alert.sensorTypeId,
            alertType: alert.alertType,
            message: alert.message
        })));
        for (const [key, alerts] of groupedExisting.entries()) {
            const [latest, ...duplicates] = alerts;
            for (const duplicate of duplicates) {
                await this.resolveAlert(tx, duplicate.id, observedAt);
            }
            if (!requestedKeys.has(key)) {
                await this.resolveAlert(tx, latest.id, observedAt);
            }
        }
        let createdCount = 0;
        for (const alert of requestedAlerts) {
            const key = this.alertKey({
                sensorTypeId: alert.sensorTypeId,
                alertType: alert.alertType,
                message: alert.message
            });
            if (groupedExisting.has(key)) {
                continue;
            }
            await tx.alert.create({
                data: {
                    deviceId: input.deviceId,
                    sensorTypeId: alert.sensorTypeId,
                    readingId: alert.readingId,
                    severity: alert.severity,
                    alertType: alert.alertType,
                    message: alert.message,
                    isActive: true,
                    createdAt: observedAt
                }
            });
            createdCount += 1;
        }
        return createdCount;
    }
    dedupeActiveAlerts(activeAlerts) {
        const uniqueAlerts = new Map();
        for (const alert of activeAlerts) {
            const key = this.alertKey({
                sensorTypeId: alert.sensorTypeId,
                alertType: alert.alertType,
                message: alert.message
            });
            if (!uniqueAlerts.has(key)) {
                uniqueAlerts.set(key, alert);
            }
        }
        return Array.from(uniqueAlerts.values());
    }
    async deriveThresholdAlerts(tx, input) {
        const metricCodes = Object.keys(input.metrics);
        if (metricCodes.length === 0) {
            return [];
        }
        const sensorConfigs = await tx.deviceSensorConfig.findMany({
            where: {
                deviceId: input.deviceId,
                alertsEnabled: true,
                sensorType: {
                    code: {
                        in: metricCodes
                    }
                }
            },
            include: {
                sensorType: true
            }
        });
        const alerts = [];
        for (const config of sensorConfigs) {
            const metricCode = config.sensorType.code;
            const metricValue = input.metrics[metricCode];
            if (metricValue === undefined) {
                continue;
            }
            const minThreshold = config.minThreshold === null ? null : Number(config.minThreshold);
            const maxThreshold = config.maxThreshold === null ? null : Number(config.maxThreshold);
            const readingId = input.readingIdsByMetric.get(metricCode) ?? null;
            const sensorTypeId = input.sensorTypeIdsByMetric.get(metricCode) ?? config.sensorTypeId;
            if (minThreshold !== null && metricValue < minThreshold) {
                alerts.push({
                    sensorTypeId,
                    readingId,
                    severity: client_1.AlertSeverity.HIGH,
                    alertType: client_1.AlertType.THRESHOLD,
                    message: `${metricCode} dropped below configured minimum at ${input.location}`
                });
            }
            if (maxThreshold !== null && metricValue > maxThreshold) {
                alerts.push({
                    sensorTypeId,
                    readingId,
                    severity: client_1.AlertSeverity.HIGH,
                    alertType: client_1.AlertType.THRESHOLD,
                    message: `${metricCode} exceeded configured limit at ${input.location}`
                });
            }
        }
        return alerts;
    }
    alertKey(input) {
        return [input.sensorTypeId ?? "system", input.alertType, input.message].join("::");
    }
    async resolveAlert(tx, alertId, resolvedAt) {
        await tx.alert.update({
            where: { id: alertId },
            data: {
                isActive: false,
                resolvedAt
            }
        });
    }
    async upsertDevice(tx, input) {
        return tx.device.upsert({
            where: {
                deviceCode: input.deviceCode
            },
            update: {
                deviceType: input.deviceType,
                status: client_1.DeviceStatus.ONLINE
            },
            create: {
                deviceCode: input.deviceCode,
                name: input.deviceCode,
                location: input.location,
                deviceType: input.deviceType,
                status: client_1.DeviceStatus.ONLINE
            }
        });
    }
    async ensureSensorType(tx, code) {
        const defaults = SENSOR_DEFINITIONS[code] ?? {
            name: code,
            unit: "unit"
        };
        return tx.sensorType.upsert({
            where: { code },
            update: {},
            create: {
                code,
                name: defaults.name,
                unit: defaults.unit
            }
        });
    }
}
exports.TelemetryService = TelemetryService;
