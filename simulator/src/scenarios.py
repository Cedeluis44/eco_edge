from __future__ import annotations

import random
from dataclasses import dataclass


@dataclass(frozen=True)
class Threshold:
    warning_max: float
    critical_max: float


def apply_anomaly(value: float, anomaly_chance: float, boost: float) -> tuple[float, bool]:
    if random.random() < anomaly_chance:
        return value + boost, True
    return value, False


def classify_severity(value: float, threshold: Threshold) -> str | None:
    if value >= threshold.critical_max:
        return "CRITICAL"
    if value >= threshold.warning_max:
        return "HIGH"
    return None