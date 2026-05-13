type HistoryFiltersProps = {
  deviceCode: string;
  metric: string;
  from: string;
  to: string;
  onDeviceChange: (value: string) => void;
  onMetricChange: (value: string) => void;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  onApplyQuickRange: (range: "1h" | "6h" | "24h") => void;
  deviceOptions: Array<{ label: string; value: string }>;
};

export function HistoryFilters({
  deviceCode,
  metric,
  from,
  to,
  onDeviceChange,
  onMetricChange,
  onFromChange,
  onToChange,
  onApplyQuickRange,
  deviceOptions
}: HistoryFiltersProps) {
  return (
    <section className="panel history-filters-panel">
      <div className="panel__header">
        <h2>Historical Explorer</h2>
        <div className="quick-range-group">
          <button type="button" className="quick-range-button" onClick={() => onApplyQuickRange("1h")}>Last 1h</button>
          <button type="button" className="quick-range-button" onClick={() => onApplyQuickRange("6h")}>Last 6h</button>
          <button type="button" className="quick-range-button" onClick={() => onApplyQuickRange("24h")}>Last 24h</button>
        </div>
      </div>

      <div className="history-filters-grid">
        <label>
          <span>Device</span>
          <select value={deviceCode} onChange={(event) => onDeviceChange(event.target.value)}>
            {deviceOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        <label>
          <span>Metric</span>
          <select value={metric} onChange={(event) => onMetricChange(event.target.value)}>
            <option value="temperature">Temperature</option>
            <option value="humidity">Humidity</option>
            <option value="light">Light</option>
            <option value="airQuality">Air Quality</option>
          </select>
        </label>

        <label>
          <span>From</span>
          <input type="datetime-local" value={from} onChange={(event) => onFromChange(event.target.value)} />
        </label>

        <label>
          <span>To</span>
          <input type="datetime-local" value={to} onChange={(event) => onToChange(event.target.value)} />
        </label>
      </div>
    </section>
  );
}