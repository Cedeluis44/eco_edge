type MetricCardProps = {
  label: string;
  value: number | null | undefined;
  unit: string;
  tone?: "default" | "warning" | "danger";
};

export function MetricCard({ label, value, unit, tone = "default" }: MetricCardProps) {
  return (
    <article className={`metric-card metric-card--${tone}`}>
      <span className="metric-card__label">{label}</span>
      <strong className="metric-card__value">{value == null ? "--" : value.toFixed(2)}</strong>
      <span className="metric-card__unit">{unit}</span>
    </article>
  );
}