from __future__ import annotations

import math
import random
from datetime import datetime, timezone
from typing import Any

from scenarios import Threshold, apply_anomaly, classify_severity


def utc_timestamp() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _metric_value(base: float, variation: float, noise: float, tick: int, phase_shift: float) -> float:
    wave = math.sin((tick / 6.0) + phase_shift)
    return base + (variation * wave) + random.uniform(-noise, noise)


def build_payload(config: dict[str, Any], profile: dict[str, Any], device: dict[str, Any], tick: int) -> dict[str, Any]:
    defaults = profile["defaults"]
    device_overrides = profile.get("devices", {}).get(device["deviceId"], {})
    thresholds = profile["thresholds"]
    anomaly_chance = float(profile.get("anomalyChance", 0.0))
    timestamp = utc_timestamp()
    metrics: dict[str, float] = {}
    alerts: list[dict[str, str]] = []

    for index, metric_name in enumerate(["temperature", "humidity", "light", "airQuality"]):
        metric_defaults = defaults[metric_name]
        metric_config = {**metric_defaults, **device_overrides.get(metric_name, {})}
        value = _metric_value(
            base=float(metric_config["base"]),
            variation=float(metric_config.get("variation", 0.0)),
            noise=float(metric_config.get("noise", metric_defaults.get("noise", 0.0))),
            tick=tick,
            phase_shift=float(index)
        )
        boost = float(metric_config.get("variation", 0.0)) * 1.6 + 8.0
        value, had_anomaly = apply_anomaly(value, anomaly_chance, boost)
        rounded_value = round(max(value, 0.0), 2)
        metrics[metric_name] = rounded_value

        threshold_config = Threshold(
            warning_max=float(thresholds[metric_name]["warningMax"]),
            critical_max=float(thresholds[metric_name]["criticalMax"])
        )
        severity = classify_severity(rounded_value, threshold_config)
        if severity:
          alerts.append(
              {
                  "metric": metric_name,
                  "type": "THRESHOLD",
                  "severity": severity,
                  "message": f"{metric_name} exceeded configured limit at {device['location']}"
              }
          )
        elif had_anomaly:
          alerts.append(
              {
                  "metric": metric_name,
                  "type": "ANOMALY",
                  "severity": "MEDIUM",
                  "message": f"{metric_name} anomaly detected at {device['location']}"
              }
          )

    return {
        "deviceId": device["deviceId"],
        "location": device["location"],
        "deviceType": "SIMULATOR",
        "timestamp": timestamp,
        "metrics": metrics,
        "aggregates": {
            "temperatureAvg1m": round(metrics["temperature"] - 0.3, 2),
            "humidityAvg1m": round(metrics["humidity"] - 0.5, 2)
        },
        "alerts": alerts
    }


def build_status_payload(device: dict[str, Any]) -> dict[str, Any]:
    return {
        "deviceId": device["deviceId"],
        "location": device["location"],
        "deviceType": "SIMULATOR",
        "timestamp": utc_timestamp(),
        "status": "ONLINE"
    }