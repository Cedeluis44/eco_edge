import type { HistoryReading } from "../types/telemetry";

type HistoryTableProps = {
  readings: HistoryReading[];
  totalRows: number;
  isOpen: boolean;
  onToggle: () => void;
};

export function HistoryTable({ readings, totalRows, isOpen, onToggle }: HistoryTableProps) {
  return (
    <section className="panel history-table-panel">
      <div className="panel__header">
        <div>
          <h2>Historical Samples</h2>
          <span>Showing {readings.length} of {totalRows} rows</span>
        </div>
        <button
          type="button"
          className="history-table-toggle"
          onClick={onToggle}
          aria-expanded={isOpen}
        >
          {isOpen ? "Hide samples" : "Show samples"}
        </button>
      </div>

      <div className={`history-table-content${isOpen ? " history-table-content--open" : ""}`} hidden={!isOpen}>
        <div className="history-table-wrapper">
        <table className="history-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Metric</th>
              <th>Value</th>
              <th>Flag</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {readings.length === 0 ? (
              <tr>
                <td colSpan={5} className="history-table__empty">No readings in the selected range.</td>
              </tr>
            ) : null}
            {readings.map((reading) => (
              <tr key={reading.id} className={reading.isAnomaly ? "history-table__row--anomaly" : undefined}>
                <td>{new Date(reading.recordedAt).toLocaleString()}</td>
                <td>{reading.metricName}</td>
                <td>{reading.value == null ? "--" : `${reading.value.toFixed(2)} ${reading.unit}`}</td>
                <td>
                  {reading.isAnomaly ? <span className="history-anomaly-dot" title="Anomaly detected" aria-label="Anomaly detected" /> : "--"}
                </td>
                <td>{reading.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    </section>
  );
}