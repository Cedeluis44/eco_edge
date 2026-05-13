"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OFFLINE_TIMEOUT_MS = void 0;
exports.getEffectiveStatus = getEffectiveStatus;
exports.mapDevice = mapDevice;
exports.mapLastState = mapLastState;
exports.mapReading = mapReading;
exports.mapAlert = mapAlert;
const client_1 = require("@prisma/client");
exports.OFFLINE_TIMEOUT_MS = 20_000;
function decimalToNumber(value) {
    if (value === null || value === undefined) {
        return null;
    }
    return Number(value);
}
function getEffectiveStatus(status, lastSeenAt) {
    if (!lastSeenAt) {
        return status;
    }
    if (Date.now() - lastSeenAt.getTime() > exports.OFFLINE_TIMEOUT_MS) {
        return client_1.DeviceStatus.OFFLINE;
    }
    return status;
}
function mapDevice(device) {
    const effectiveStatus = getEffectiveStatus(device.lastState?.status ?? device.status, device.lastState?.lastSeenAt);
    return {
        id: device.id,
        deviceCode: device.deviceCode,
        name: device.name,
        location: device.location,
        deviceType: device.deviceType,
        status: effectiveStatus,
        createdAt: device.createdAt.toISOString(),
        updatedAt: device.updatedAt.toISOString(),
        lastState: device.lastState ? mapLastState(device.lastState) : null,
        sensorConfigs: device.sensorConfigs?.map((config) => ({
            id: config.id,
            sensorType: {
                id: config.sensorType.id,
                code: config.sensorType.code,
                name: config.sensorType.name,
                unit: config.sensorType.unit
            },
            minThreshold: decimalToNumber(config.minThreshold),
            maxThreshold: decimalToNumber(config.maxThreshold),
            samplingIntervalSec: config.samplingIntervalSec,
            alertsEnabled: config.alertsEnabled,
            createdAt: config.createdAt.toISOString(),
            updatedAt: config.updatedAt.toISOString()
        })) ?? []
    };
}
function mapLastState(lastState) {
    const effectiveStatus = getEffectiveStatus(lastState.status, lastState.lastSeenAt);
    return {
        deviceId: lastState.deviceId,
        lastSeenAt: lastState.lastSeenAt.toISOString(),
        temperature: decimalToNumber(lastState.temperature),
        humidity: decimalToNumber(lastState.humidity),
        light: decimalToNumber(lastState.light),
        airQuality: decimalToNumber(lastState.airQuality),
        status: effectiveStatus,
        updatedAt: lastState.updatedAt.toISOString(),
        device: "device" in lastState
            ? {
                id: lastState.device.id,
                deviceCode: lastState.device.deviceCode,
                name: lastState.device.name,
                location: lastState.device.location,
                deviceType: lastState.device.deviceType
            }
            : undefined
    };
}
function mapReading(reading) {
    return {
        id: reading.id,
        deviceId: reading.deviceId,
        deviceCode: reading.device.deviceCode,
        deviceName: reading.device.name,
        metric: reading.sensorType.code,
        metricName: reading.sensorType.name,
        unit: reading.sensorType.unit,
        value: decimalToNumber(reading.value),
        isAnomaly: reading.isAnomaly,
        source: reading.source,
        recordedAt: reading.recordedAt.toISOString(),
        createdAt: reading.createdAt.toISOString()
    };
}
function mapAlert(alert) {
    return {
        id: alert.id,
        deviceId: alert.deviceId,
        deviceCode: alert.device.deviceCode,
        deviceName: alert.device.name,
        metric: alert.sensorType?.code ?? null,
        metricName: alert.sensorType?.name ?? null,
        severity: alert.severity,
        alertType: alert.alertType,
        message: alert.message,
        isActive: alert.isActive,
        readingId: alert.readingId,
        createdAt: alert.createdAt.toISOString(),
        resolvedAt: alert.resolvedAt?.toISOString() ?? null
    };
}
