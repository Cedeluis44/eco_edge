import type { AlertItem, DeviceSummary } from "../types/telemetry";

type AnomalyRecordsPanelProps = {
  records: AlertItem[];
  selectedDevice: DeviceSummary | null;
};

export function AnomalyRecordsPanel({ records, selectedDevice }: AnomalyRecordsPanelProps) {
  if (!selectedDevice || selectedDevice.deviceType !== "RASPBERRY_PI") {
    return (
      <div className="anomaly-records">
        <p className="anomaly-records__notice">
          Stored anomaly records are only kept for the physical real-time node.
        </p>
      </div>
    );
  }

  return (
    <div className="anomaly-records">
      {records.length === 0 ? (
        <p className="anomaly-records__notice">
          No real-time anomaly records have been stored for this node yet.
        </p>
      ) : (
        <div className="history-table-wrapper">
          <table className="anomaly-records__table">
            <thead>
              <tr>
                <th>Detected At</th>
                <th>Metric</th>
                <th>Severity</th>
                <th>Status</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  <td>{new Date(record.createdAt).toLocaleString()}</td>
                  <td>{record.metricName ?? record.metric ?? "System"}</td>
                  <td>
                    <span className="anomaly-records__severity">{record.severity}</span>
                  </td>
                  <td>{record.isActive ? "Active" : "Resolved"}</td>
                  <td>
                    <p className="anomaly-records__message">{record.message}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
