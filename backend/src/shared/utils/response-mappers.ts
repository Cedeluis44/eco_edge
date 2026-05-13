import {
  Alert,
  Device,
  DeviceLastState,
  DeviceSensorConfig,
  DeviceStatus,
  Prisma,
  Reading,
  SensorType
} from "@prisma/client";

export const OFFLINE_TIMEOUT_MS = 20_000;

function decimalToNumber(value: Prisma.Decimal | number | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  return Number(value);
}

type DeviceWithRelations = Device & {
  lastState: DeviceLastState | null;
  sensorConfigs?: Array<DeviceSensorConfig & { sensorType: SensorType }>;
};

type ReadingWithRelations = Reading & {
  device: Device;
  sensorType: SensorType;
};

type AlertWithRelations = Alert & {
  device: Device;
  sensorType: SensorType | null;
  reading?: Reading | null;
};

type LastStateWithDevice = DeviceLastState & {
  device: Device;
};

export function getEffectiveStatus(status: DeviceStatus, lastSeenAt?: Date): DeviceStatus {
  if (!lastSeenAt) {
    return status;
  }

  if (Date.now() - lastSeenAt.getTime() > OFFLINE_TIMEOUT_MS) {
    return DeviceStatus.OFFLINE;
  }

  return status;
}

export function mapDevice(device: DeviceWithRelations) {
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
    sensorConfigs:
      device.sensorConfigs?.map((config) => ({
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

export function mapLastState(lastState: DeviceLastState | LastStateWithDevice) {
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
    device:
      "device" in lastState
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

export function mapReading(reading: ReadingWithRelations) {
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

export function mapAlert(alert: AlertWithRelations) {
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