import { useEffect, useMemo, useRef, useState } from "react";

import { AlertsList } from "../components/AlertsList";
import { DevicePanel } from "../components/DevicePanel";
import { HistoryChart } from "../components/HistoryChart";
import { HistoryFilters } from "../components/HistoryFilters";
import { HistoryTable } from "../components/HistoryTable";
import { MetricCard } from "../components/MetricCard";
import { AnomalyRecordsPanel } from "../components/AnomalyRecordsPanel";
import { ThresholdSettingsEditor } from "../components/ThresholdSettingsEditor";
import { fetchActiveAlerts, fetchDevices, fetchHistory, fetchLatestReadings, fetchRealtimeAnomalies, updateSensorConfig } from "../services/api";
import { getSocket } from "../services/socket";
import type { AlertItem, DeviceState, DeviceSummary, HistoryReading, ProcessedRealtimePayload, SensorConfig } from "../types/telemetry";

type SocketEnvelope<TPayload> = {
  topic: string;
  payload: TPayload;
};

const metricUnits = {
  temperature: "C",
  humidity: "%",
  light: "lux",
  airQuality: "ppm"
} as const;

const MAX_HISTORY_TABLE_ROWS = 24;
const DEFAULT_HISTORY_LIMIT = 720;
const MAX_HISTORY_FETCH_LIMIT = 20_000;

function toDeviceStateMap(items: DeviceState[]) {
  return new Map(items.map((item) => [item.device?.deviceCode ?? item.deviceId, item]));
}

function mergeHistoryReadings(existing: HistoryReading[], incoming: HistoryReading[]): HistoryReading[] {
  const merged = new Map<string, HistoryReading>();

  for (const reading of [...existing, ...incoming]) {
    merged.set(reading.id, reading);
  }

  return Array.from(merged.values())
    .sort((left, right) => new Date(left.recordedAt).getTime() - new Date(right.recordedAt).getTime());
}

function estimateHistoryLimit(fromDate: string, toDate: string): number {
  if (!fromDate || !toDate) {
    return DEFAULT_HISTORY_LIMIT;
  }

  const fromTime = new Date(fromDate).getTime();
  const toTime = new Date(toDate).getTime();
  const rangeMs = Math.max(toTime - fromTime, 0);
  const estimatedSamples = Math.ceil(rangeMs / 5_000) + 120;

  return Math.min(Math.max(estimatedSamples, DEFAULT_HISTORY_LIMIT), MAX_HISTORY_FETCH_LIMIT);
}

export function App() {
  const [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [latestByCode, setLatestByCode] = useState<Map<string, DeviceState>>(new Map());
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [realtimeAnomalies, setRealtimeAnomalies] = useState<AlertItem[]>([]);
  const [historyByMetric, setHistoryByMetric] = useState<Record<string, HistoryReading[]>>({});
  const [selectedDeviceCode, setSelectedDeviceCode] = useState<string>("node-library-01");
  const [selectedMetric, setSelectedMetric] = useState<string>("temperature");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [isHistoryTableOpen, setIsHistoryTableOpen] = useState(false);
  const [detailsTab, setDetailsTab] = useState<"thresholds" | "anomalies">("thresholds");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const historyRequestIdRef = useRef(0);

  function toDateTimeLocalString(date: Date): string {
    const offset = date.getTimezoneOffset();
    const localDate = new Date(date.getTime() - offset * 60_000);
    return localDate.toISOString().slice(0, 16);
  }

  function applyQuickRange(range: "1h" | "6h" | "24h") {
    const now = new Date();
    const nextTo = toDateTimeLocalString(now);
    const nextFrom = new Date(now);
    const hours = range === "1h" ? 1 : range === "6h" ? 6 : 24;
    nextFrom.setHours(now.getHours() - hours);
    setFromDate(toDateTimeLocalString(nextFrom));
    setToDate(nextTo);
  }

  useEffect(() => {
    async function load() {
      try {
        const [deviceItems, latestItems, alertItems] = await Promise.all([
          fetchDevices(),
          fetchLatestReadings(),
          fetchActiveAlerts()
        ]);

        setDevices(deviceItems);
        setLatestByCode(toDeviceStateMap(latestItems));

        const initialDeviceCode = deviceItems[0]?.deviceCode ?? selectedDeviceCode;
        setSelectedDeviceCode(initialDeviceCode);
        applyQuickRange("6h");

        const historyItems = await fetchHistory({
          deviceCode: initialDeviceCode,
          metric: selectedMetric,
          limit: DEFAULT_HISTORY_LIMIT
        });
        const anomalyItems = await fetchRealtimeAnomalies(initialDeviceCode);
        setHistoryByMetric({
          [selectedMetric]: historyItems.reverse()
        });
        setAlerts(alertItems);
        setRealtimeAnomalies(anomalyItems);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "Failed to load EcoEdge dashboard");
      } finally {
        setIsLoading(false);
      }
    }

    void load();
  }, []);

  useEffect(() => {
    setHistoryByMetric({});
  }, [selectedDeviceCode, fromDate, toDate]);

  useEffect(() => {
    if (!selectedDeviceCode) {
      setRealtimeAnomalies([]);
      return;
    }

    void fetchRealtimeAnomalies(selectedDeviceCode)
      .then(setRealtimeAnomalies)
      .catch(() => undefined);
  }, [selectedDeviceCode]);

  useEffect(() => {
    async function loadHistory() {
      if (!selectedDeviceCode) {
        return;
      }

      const requestId = historyRequestIdRef.current + 1;
      historyRequestIdRef.current = requestId;

      try {
        const historyItems = await fetchHistory({
          deviceCode: selectedDeviceCode,
          metric: selectedMetric,
          from: fromDate ? new Date(fromDate).toISOString() : undefined,
          to: toDate ? new Date(toDate).toISOString() : undefined,
          limit: estimateHistoryLimit(fromDate, toDate)
        });

        if (historyRequestIdRef.current !== requestId) {
          return;
        }

        setHistoryByMetric((current) => ({
          ...current,
          [selectedMetric]: mergeHistoryReadings(current[selectedMetric] ?? [], historyItems.reverse())
        }));
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "Failed to update history");
      }
    }

    void loadHistory();
  }, [selectedDeviceCode, selectedMetric, fromDate, toDate]);

  useEffect(() => {
    const socket = getSocket();

    const handleReading = (event: SocketEnvelope<ProcessedRealtimePayload>) => {
      const { payload } = event;
      const anomalyMetrics = new Set(
        payload.alerts
          .filter((alert) => alert.type === "ANOMALY" && typeof alert.metric === "string")
          .map((alert) => alert.metric as string)
      );

      if (payload.alerts.length > 0) {
        void fetchActiveAlerts().then(setAlerts).catch(() => undefined);
      }

      if (payload.deviceId === selectedDeviceCode && payload.alerts.some((alert) => alert.type === "ANOMALY")) {
        void fetchRealtimeAnomalies(selectedDeviceCode).then(setRealtimeAnomalies).catch(() => undefined);
      }

      setLatestByCode((current) => {
        const next = new Map(current);
        const previous = current.get(payload.deviceId);
        next.set(payload.deviceId, {
          deviceId: previous?.deviceId ?? payload.deviceId,
          lastSeenAt: payload.timestamp,
          temperature: payload.metrics.temperature ?? previous?.temperature ?? null,
          humidity: payload.metrics.humidity ?? previous?.humidity ?? null,
          light: payload.metrics.light ?? previous?.light ?? null,
          airQuality: payload.metrics.airQuality ?? previous?.airQuality ?? null,
          status: previous?.status ?? "ONLINE",
          updatedAt: payload.timestamp,
          device: previous?.device ?? devices.find((device) => device.deviceCode === payload.deviceId)
            ? {
                id: previous?.device?.id ?? devices.find((device) => device.deviceCode === payload.deviceId)?.id ?? payload.deviceId,
                deviceCode: payload.deviceId,
                name: previous?.device?.name ?? devices.find((device) => device.deviceCode === payload.deviceId)?.name ?? payload.deviceId,
                location: payload.location,
                deviceType: previous?.device?.deviceType ?? "SIMULATOR"
              }
            : undefined
        });
        return next;
      });

      if (payload.deviceId === selectedDeviceCode) {
        const recordedAt = payload.timestamp;
        setHistoryByMetric((current) => {
          const next = { ...current };

          for (const [metric, value] of Object.entries(payload.metrics)) {
            if (value == null) {
              continue;
            }

            const nextReading = {
              id: `${payload.deviceId}-${metric}-${recordedAt}`,
              deviceId: payload.deviceId,
              deviceCode: payload.deviceId,
              deviceName: payload.deviceId,
              metric,
              metricName: metric,
              unit: metricUnits[metric as keyof typeof metricUnits] ?? "unit",
              value,
              isAnomaly: anomalyMetrics.has(metric),
              source: "EDGE_PROCESSED",
              recordedAt,
              createdAt: recordedAt
            };

            next[metric] = mergeHistoryReadings(next[metric] ?? [], [nextReading]);
          }

          return next;
        });
      }
    };

    const handleAlert = () => {
      void fetchActiveAlerts().then(setAlerts).catch(() => undefined);
    };

    socket.on("reading:new", handleReading);
    socket.on("alert:new", handleAlert);
    const handleStatus = () => {
      void fetchLatestReadings().then((items) => setLatestByCode(toDeviceStateMap(items))).catch(() => undefined);
    };

    socket.on("device:status", handleStatus);

    return () => {
      socket.off("reading:new", handleReading);
      socket.off("alert:new", handleAlert);
      socket.off("device:status", handleStatus);
    };
  }, [devices, selectedDeviceCode, selectedMetric]);

  const selectedState = useMemo(() => latestByCode.get(selectedDeviceCode), [latestByCode, selectedDeviceCode]);

  const history = useMemo(
    () => historyByMetric[selectedMetric] ?? [],
    [historyByMetric, selectedMetric]
  );

  const selectedDevice = useMemo(
    () => devices.find((device) => device.deviceCode === selectedDeviceCode) ?? null,
    [devices, selectedDeviceCode]
  );

  const deviceOptions = useMemo(
    () => devices.map((device) => ({ label: device.name, value: device.deviceCode })),
    [devices]
  );

  const historyTableRows = useMemo(
    () => history.slice().reverse().slice(0, MAX_HISTORY_TABLE_ROWS),
    [history]
  );

  async function handleSaveSensorConfig(
    configId: string,
    values: { minThreshold: number | null; maxThreshold: number | null; samplingIntervalSec: number | null }
  ) {
    if (!selectedDevice) {
      return;
    }

    const updatedConfig = await updateSensorConfig(selectedDevice.id, configId, values);

    setDevices((current) => current.map((device) => {
      if (device.id !== selectedDevice.id) {
        return device;
      }

      return {
        ...device,
        sensorConfigs: device.sensorConfigs.map((config): SensorConfig => (
          config.id === configId ? updatedConfig : config
        ))
      };
    }));
  }

  if (isLoading) {
    return <main className="app-shell"><p className="status-banner">Loading EcoEdge dashboard...</p></main>;
  }

  return (
    <main className="app-shell">
      <section className="hero-panel">
        <div>
          <p className="eyebrow">EcoEdge Campus Monitor</p>
          <h1>Environmental conditions, alerts, and device health in one live console.</h1>
          <p className="hero-copy">
            The dashboard is connected to the local MQTT simulation pipeline and PostgreSQL-backed backend.
          </p>
        </div>
        <div className="hero-meta">
          <span className="status-pill">Backend online</span>
          <span className="status-pill status-pill--soft">Broker online</span>
          <span className="status-pill status-pill--accent">DB synced</span>
        </div>
      </section>

      {errorMessage ? <p className="status-banner status-banner--error">{errorMessage}</p> : null}

      <DevicePanel
        devices={devices}
        selectedDeviceCode={selectedDeviceCode}
        onSelect={setSelectedDeviceCode}
      />

      <section className="dashboard-grid dashboard-grid--top-tools">
        <HistoryFilters
          deviceCode={selectedDeviceCode}
          metric={selectedMetric}
          from={fromDate}
          to={toDate}
          onDeviceChange={setSelectedDeviceCode}
          onMetricChange={setSelectedMetric}
          onFromChange={setFromDate}
          onToChange={setToDate}
          onApplyQuickRange={applyQuickRange}
          deviceOptions={deviceOptions}
        />
      </section>

      <section className="dashboard-grid">
        <section className="panel metrics-panel">
          <div className="panel__header">
            <h2>{selectedDevice?.name ?? "Selected node"}</h2>
            <span>{selectedDevice?.location ?? "No location"}</span>
          </div>

          <div className="metrics-grid">
            <MetricCard label="Temperature" value={selectedState?.temperature} unit="C" />
            <MetricCard label="Humidity" value={selectedState?.humidity} unit="%" />
            <MetricCard label="Light" value={selectedState?.light} unit="lux" />
            <MetricCard label="Air Quality" value={selectedState?.airQuality} unit="ppm" tone={(selectedState?.airQuality ?? 0) > 820 ? "danger" : "default"} />
          </div>

          <div className="device-summary">
            <div>
              <span>Status</span>
              <strong>{selectedState?.status ?? selectedDevice?.status ?? "UNKNOWN"}</strong>
            </div>
            <div>
              <span>Last update</span>
              <strong>{selectedState ? new Date(selectedState.lastSeenAt).toLocaleString() : "--"}</strong>
            </div>
            <div>
              <span>Mode</span>
              <strong>{selectedDevice?.deviceType ?? "SIMULATOR"}</strong>
            </div>
          </div>
        </section>

        <HistoryChart readings={history} metric={selectedMetric} />
      </section>

      <HistoryTable
        readings={historyTableRows}
        totalRows={history.length}
        isOpen={isHistoryTableOpen}
        onToggle={() => setIsHistoryTableOpen((current) => !current)}
      />

      <section className="dashboard-grid dashboard-grid--bottom">
        <AlertsList alerts={alerts} />

        <section className="panel thresholds-panel">
          <div className="panel__header">
            <div>
              <h2>{detailsTab === "thresholds" ? "Threshold Settings" : "Anomaly Records"}</h2>
              <span>
                {detailsTab === "thresholds"
                  ? `${selectedDevice?.sensorConfigs.length ?? 0} metrics`
                  : `${realtimeAnomalies.length} stored records`}
              </span>
            </div>
            <div className="detail-tabs" role="tablist" aria-label="Device detail tabs">
              <button
                type="button"
                className={`detail-tab${detailsTab === "thresholds" ? " detail-tab--active" : ""}`}
                onClick={() => setDetailsTab("thresholds")}
                role="tab"
                aria-selected={detailsTab === "thresholds"}
              >
                Thresholds
              </button>
              <button
                type="button"
                className={`detail-tab${detailsTab === "anomalies" ? " detail-tab--active" : ""}`}
                onClick={() => setDetailsTab("anomalies")}
                role="tab"
                aria-selected={detailsTab === "anomalies"}
              >
                Anomalies
              </button>
            </div>
          </div>

          {detailsTab === "thresholds" ? (
            <ThresholdSettingsEditor
              sensorConfigs={selectedDevice?.sensorConfigs ?? []}
              onSave={handleSaveSensorConfig}
            />
          ) : (
            <AnomalyRecordsPanel
              records={realtimeAnomalies}
              selectedDevice={selectedDevice}
            />
          )}
        </section>
      </section>
    </main>
  );
}