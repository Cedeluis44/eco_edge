import type { AlertItem } from "../types/telemetry";

type AlertsListProps = {
  alerts: AlertItem[];
};

export function AlertsList({ alerts }: AlertsListProps) {
  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Active Alerts</h2>
        <span>{alerts.length} items</span>
      </div>

      <div className="alerts-list">
        {alerts.length === 0 ? <p className="empty-state">No active alerts right now.</p> : null}
        {alerts.map((alert) => (
          <article key={alert.id} className={`alert-card alert-card--${alert.severity.toLowerCase()}`}>
            <div>
              <strong>{alert.deviceName}</strong>
              <p>{alert.message}</p>
            </div>
            <div className="alert-card__meta">
              <span>{alert.metricName ?? alert.metric ?? "System"}</span>
              <time>{new Date(alert.createdAt).toLocaleTimeString()}</time>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}