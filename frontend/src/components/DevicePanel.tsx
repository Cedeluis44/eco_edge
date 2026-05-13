import type { DeviceSummary } from "../types/telemetry";

type DevicePanelProps = {
  devices: DeviceSummary[];
  selectedDeviceCode: string;
  onSelect: (deviceCode: string) => void;
};

export function DevicePanel({ devices, selectedDeviceCode, onSelect }: DevicePanelProps) {
  return (
    <section className="panel device-panel">
      <div className="panel__header">
        <h2>Monitored Nodes</h2>
        <span>{devices.length} active nodes</span>
      </div>

      <div className="device-list">
        {devices.map((device) => (
          <button
            key={device.id}
            className={`device-chip ${selectedDeviceCode === device.deviceCode ? "device-chip--active" : ""}`}
            onClick={() => onSelect(device.deviceCode)}
            type="button"
          >
            <span>{device.name}</span>
            <small>{device.location}</small>
          </button>
        ))}
      </div>
    </section>
  );
}