import type { AlertItem, DeviceState, DeviceSummary, HistoryFilter, HistoryReading, SensorConfig } from "../types/telemetry";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000";

async function requestJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`);
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export const apiBaseUrl = API_BASE_URL;

export async function fetchDevices(): Promise<DeviceSummary[]> {
  const data = await requestJson<{ items: DeviceSummary[] }>("/api/devices");
  return data.items;
}

export async function fetchLatestReadings(): Promise<DeviceState[]> {
  const data = await requestJson<{ items: DeviceState[] }>("/api/readings/latest");
  return data.items;
}

export async function fetchActiveAlerts(): Promise<AlertItem[]> {
  const data = await requestJson<{ items: AlertItem[] }>("/api/alerts/active");
  return data.items;
}

export async function fetchRealtimeAnomalies(deviceCode?: string): Promise<AlertItem[]> {
  const query = new URLSearchParams();

  if (deviceCode) {
    query.set("deviceCode", deviceCode);
  }

  query.set("limit", "100");

  const suffix = query.toString();
  const data = await requestJson<{ items: AlertItem[] }>(`/api/alerts/anomalies/realtime${suffix ? `?${suffix}` : ""}`);
  return data.items;
}

export async function fetchHistory(filter: HistoryFilter): Promise<HistoryReading[]> {
  const query = new URLSearchParams({
    deviceCode: filter.deviceCode,
    limit: String(filter.limit ?? 120)
  });

  if (filter.metric) {
    query.set("metric", filter.metric);
  }

  if (filter.from) {
    query.set("from", filter.from);
  }

  if (filter.to) {
    query.set("to", filter.to);
  }

  const data = await requestJson<{ items: HistoryReading[] }>(`/api/readings/history?${query.toString()}`);
  return data.items;
}

export async function triggerAlert(input: {
  deviceCode: string;
  metric?: string;
  severity?: string;
  alertType?: string;
  message: string;
}): Promise<AlertItem> {
  const response = await fetch(`${API_BASE_URL}/api/alerts/trigger`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(input)
  });

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }

  return response.json() as Promise<AlertItem>;
}

export async function updateSensorConfig(
  deviceId: string,
  configId: string,
  input: {
    minThreshold?: number | null;
    maxThreshold?: number | null;
    samplingIntervalSec?: number | null;
  }
): Promise<SensorConfig> {
  const response = await fetch(`${API_BASE_URL}/api/devices/${deviceId}/sensor-configs/${configId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(input)
  });

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }

  return response.json() as Promise<SensorConfig>;
}