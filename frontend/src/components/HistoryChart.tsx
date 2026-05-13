import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

import type { HistoryReading } from "../types/telemetry";

type HistoryChartProps = {
  readings: HistoryReading[];
  metric: string;
};

type ChartDotProps = {
  cx?: number;
  cy?: number;
  payload?: {
    isAnomaly?: boolean;
  };
};

export function HistoryChart({ readings, metric }: HistoryChartProps) {
  const metricReadings = [...readings].filter((reading) => reading.metric === metric);
  const chartData = metricReadings.map((reading) => ({
    recordedAt: reading.recordedAt,
    value: reading.value ?? 0,
    isAnomaly: reading.isAnomaly
  }));

  const renderDot = (props: ChartDotProps) => {
    const { cx, cy, payload } = props;

    if (typeof cx !== "number" || typeof cy !== "number" || !payload?.isAnomaly) {
      return <circle cx={cx ?? 0} cy={cy ?? 0} r={0} fill="transparent" stroke="none" />;
    }

    return (
      <circle
        cx={cx}
        cy={cy}
        r={5}
        fill="#ef476f"
        stroke="#ffffff"
        strokeWidth={2}
      />
    );
  };

  const timeSpanMs = chartData.length > 1
    ? new Date(chartData[chartData.length - 1].recordedAt).getTime() - new Date(chartData[0].recordedAt).getTime()
    : 0;

  const formatTick = (value: string) => {
    const date = new Date(value);

    if (timeSpanMs >= 12 * 60 * 60 * 1000) {
      return date.toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    }

    if (timeSpanMs >= 60 * 60 * 1000) {
      return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
      });
    }

    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  };

  const stroke = metric === "airQuality" ? "#ef476f" : metric === "humidity" ? "#118ab2" : metric === "light" ? "#ff9f1c" : "#168aad";

  return (
    <section className="panel chart-panel">
      <div className="panel__header">
        <h2>Filtered Trend</h2>
        <span>{metric} in selected range</span>
      </div>

      <div className="chart-wrapper">
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData} margin={{ top: 16, right: 8, left: -16, bottom: 8 }}>
            <CartesianGrid stroke="rgba(22, 44, 52, 0.1)" strokeDasharray="4 4" />
            <XAxis dataKey="recordedAt" stroke="#33535d" tickFormatter={formatTick} minTickGap={24} />
            <YAxis stroke="#33535d" />
            <Tooltip
              labelFormatter={(value) => new Date(value).toLocaleString()}
              formatter={(value, _name, item) => {
                const label = item?.payload?.isAnomaly ? `${metric} (anomaly)` : metric;
                return [typeof value === "number" ? value.toFixed(2) : value, label];
              }}
            />
            <Line type="monotone" dataKey="value" stroke={stroke} strokeWidth={3} dot={renderDot} activeDot={{ r: 6 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}