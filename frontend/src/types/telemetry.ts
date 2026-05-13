export type DeviceSummary = {
  id: string;
  deviceCode: string;
  name: string;
  location: string;
  deviceType: string;
  status: string;
  lastState: DeviceState | null;
  sensorConfigs: SensorConfig[];
};

export type SensorConfig = {
  id: string;
  minThreshold: number | null;
  maxThreshold: number | null;
  samplingIntervalSec: number | null;
  alertsEnabled: boolean;
  sensorType: {
    id: string;
    code: string;
    name: string;
    unit: string;
  };
};

export type DeviceState = {
  deviceId: string;
  lastSeenAt: string;
  temperature: number | null;
  humidity: number | null;
  light: number | null;
  airQuality: number | null;
  status: string;
  updatedAt: string;
  device?: {
    id: string;
    deviceCode: string;
    name: string;
    location: string;
    deviceType: string;
  };
};

export type AlertItem = {
  id: string;
  deviceId: string;
  deviceCode: string;
  deviceName: string;
  metric: string | null;
  metricName: string | null;
  severity: string;
  alertType: string;
  message: string;
  isActive: boolean;
  readingId: string | null;
  createdAt: string;
  resolvedAt: string | null;
};

export type HistoryReading = {
  id: string;
  deviceId: string;
  deviceCode: string;
  deviceName: string;
  metric: string;
  metricName: string;
  unit: string;
  value: number | null;
  isAnomaly: boolean;
  source: string;
  recordedAt: string;
  createdAt: string;
};

export type HistoryFilter = {
  deviceCode: string;
  metric?: string;
  from?: string;
  to?: string;
  limit?: number;
};

export type ProcessedRealtimePayload = {
  deviceId: string;
  location: string;
  timestamp: string;
  metrics: {
    temperature?: number;
    humidity?: number;
    light?: number;
    airQuality?: number;
  };
  alerts: Array<{
    metric?: string;
    type: string;
    severity: string;
    message: string;
  }>;
};