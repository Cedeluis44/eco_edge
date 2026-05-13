from __future__ import annotations

import argparse
import json
import time
from collections import deque
from datetime import datetime, timezone
from statistics import mean, pstdev
from urllib.error import URLError
from urllib.request import urlopen

import paho.mqtt.client as mqtt
import serial

METRIC_CODES = {"temperature", "humidity"}
FILTER_WINDOW_SIZE = 3
MIN_BASELINE_SAMPLES = 5
MIN_ANOMALY_DELTA = {
    "temperature": 1.5,
    "humidity": 4.0
}


def utc_timestamp() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Publish DHT22 readings from Arduino Mega to EcoEdge MQTT topics")
    parser.add_argument("--serial-port", default="/dev/ttyACM0", help="Serial port where the Arduino Mega is connected")
    parser.add_argument("--baud-rate", type=int, default=115200, help="Arduino serial baud rate")
    parser.add_argument("--mqtt-host", default="localhost", help="Mosquitto host or IP address")
    parser.add_argument("--mqtt-port", type=int, default=1883, help="Mosquitto TCP port")
    parser.add_argument("--api-base-url", default="http://localhost:4000", help="Backend base URL used to read sensor configuration")
    parser.add_argument("--config-refresh-sec", type=int, default=15, help="How often to refresh sampling config from the backend")
    parser.add_argument("--device-id", default="node-real-dht22-01", help="EcoEdge device id for the real node")
    parser.add_argument("--location", default="Physical Station", help="Physical location shown in the dashboard")
    parser.add_argument("--status-every", type=int, default=3, help="Publish status message every N samples")
    parser.add_argument("--device-type", default="RASPBERRY_PI", help="Device type sent to the backend")
    parser.add_argument("--rolling-window-sec", type=int, default=60, help="Raw sample window used for local edge processing")
    parser.add_argument("--anomaly-sigma-threshold", type=float, default=2.5, help="Sigma multiplier used for local anomaly detection")
    return parser


def connect_mqtt(host: str, port: int) -> mqtt.Client:
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="ecoedge-rpi-dht22-bridge")
    client.connect(host, port, keepalive=30)
    client.loop_start()
    return client


def fetch_sampling_interval_sec(api_base_url: str, device_id: str) -> int | None:
    request_url = f"{api_base_url.rstrip('/')}/api/devices"

    with urlopen(request_url, timeout=5) as response:
        payload = json.load(response)

    items = payload.get("items", [])
    device = next((item for item in items if item.get("deviceCode") == device_id), None)
    if device is None:
        raise ValueError(f"Device {device_id} was not found in backend configuration")

    intervals: list[int] = []
    for config in device.get("sensorConfigs", []):
        sensor_type = config.get("sensorType", {})
        sensor_code = sensor_type.get("code")
        interval = config.get("samplingIntervalSec")

        if sensor_code not in METRIC_CODES or interval is None:
            continue

        try:
            parsed_interval = int(interval)
        except (TypeError, ValueError):
            continue

        if parsed_interval > 0:
            intervals.append(parsed_interval)

    if not intervals:
        return None

    return min(intervals)


def prune_samples(samples: deque[dict[str, float]], rolling_window_sec: int) -> None:
    cutoff = time.monotonic() - max(rolling_window_sec, 1)
    while samples and samples[0]["receivedAt"] < cutoff:
        samples.popleft()


def filtered_metric(samples: deque[dict[str, float]], metric: str) -> float:
    recent_values = [sample[metric] for sample in list(samples)[-FILTER_WINDOW_SIZE:]]
    return mean(recent_values)


def aggregate_metric(samples: deque[dict[str, float]], metric: str) -> float:
    return mean(sample[metric] for sample in samples)


def detect_anomaly(
    baseline_samples: list[dict[str, float]],
    metric: str,
    current_value: float,
    sigma_threshold: float,
    location: str
) -> dict[str, str] | None:
    if len(baseline_samples) < MIN_BASELINE_SAMPLES:
        return None

    baseline_values = [sample[metric] for sample in baseline_samples]
    baseline_mean = mean(baseline_values)
    baseline_std_dev = pstdev(baseline_values)
    delta = abs(current_value - baseline_mean)
    min_delta = MIN_ANOMALY_DELTA[metric]

    if baseline_std_dev == 0:
        is_anomalous = delta >= min_delta
    else:
        is_anomalous = delta >= max(min_delta, baseline_std_dev * sigma_threshold)

    if not is_anomalous:
        return None

    return {
        "metric": metric,
        "type": "ANOMALY",
        "severity": "MEDIUM",
        "message": f"{metric} deviates from the recent edge baseline at {location}"
    }

def main() -> None:
    parser = build_parser()
    args = parser.parse_args()

    serial_connection = serial.Serial(args.serial_port, args.baud_rate, timeout=2)
    mqtt_client = connect_mqtt(args.mqtt_host, args.mqtt_port)
    processed_topic = f"ecoedge/campus/node/{args.device_id}/processed"
    status_topic = f"ecoedge/campus/node/{args.device_id}/status"
    sample_count = 0
    effective_interval_sec = 5
    last_config_refresh_at = 0.0
    last_published_at = 0.0
    raw_samples: deque[dict[str, float]] = deque()

    print(f"Listening on {args.serial_port} and publishing to {processed_topic}")

    try:
      while True:
        now = time.monotonic()
        if now - last_config_refresh_at >= max(args.config_refresh_sec, 1):
            try:
                configured_interval = fetch_sampling_interval_sec(args.api_base_url, args.device_id)
                if configured_interval is not None and configured_interval != effective_interval_sec:
                    effective_interval_sec = configured_interval
                    print(
                        "Updated effective sample interval from backend config: "
                        f"{effective_interval_sec}s"
                    )
            except (URLError, ValueError, TimeoutError) as error:
                print(f"Failed to refresh sampling config from backend: {error}")
            finally:
                last_config_refresh_at = now

        raw_line = serial_connection.readline().decode("utf-8", errors="ignore").strip()
        if not raw_line:
            continue

        try:
            payload = json.loads(raw_line)
        except json.JSONDecodeError:
            print(f"Ignored non-JSON serial payload: {raw_line}")
            continue

        if "error" in payload:
            print(f"Sensor read error: {payload['error']}")
            continue

        temperature = float(payload["temperature"])
        humidity = float(payload["humidity"])

        baseline_samples = list(raw_samples)
        sample = {
            "receivedAt": time.monotonic(),
            "temperature": temperature,
            "humidity": humidity
        }
        raw_samples.append(sample)
        prune_samples(raw_samples, args.rolling_window_sec)

        edge_alerts: list[dict[str, str]] = []
        for metric in sorted(METRIC_CODES):
            alert = detect_anomaly(
                baseline_samples=baseline_samples,
                metric=metric,
                current_value=sample[metric],
                sigma_threshold=args.anomaly_sigma_threshold,
                location=args.location
            )
            if alert:
                edge_alerts.append(alert)

        publish_due = last_published_at == 0.0 or (time.monotonic() - last_published_at) >= effective_interval_sec
        if not publish_due:
            continue

        processed_temperature = filtered_metric(raw_samples, "temperature")
        processed_humidity = filtered_metric(raw_samples, "humidity")
        temperature_avg_1m = aggregate_metric(raw_samples, "temperature")
        humidity_avg_1m = aggregate_metric(raw_samples, "humidity")

        processed_payload = {
            "deviceId": args.device_id,
            "location": args.location,
            "deviceType": args.device_type,
            "timestamp": utc_timestamp(),
            "metrics": {
                "temperature": round(processed_temperature, 2),
                "humidity": round(processed_humidity, 2)
            },
            "aggregates": {
                "temperatureAvg1m": round(temperature_avg_1m, 2),
                "humidityAvg1m": round(humidity_avg_1m, 2)
            },
            "alerts": edge_alerts
        }

        mqtt_client.publish(processed_topic, json.dumps(processed_payload), qos=0, retain=False)
        last_published_at = time.monotonic()
        sample_count += 1
        print(
            f"Published reading #{sample_count}: raw(T={temperature:.2f}C H={humidity:.2f}%) "
            f"processed(T={processed_temperature:.2f}C H={processed_humidity:.2f}%) "
            f"(interval={effective_interval_sec}s alerts={len(edge_alerts)})"
        )

        if sample_count % args.status_every == 0:
            status_payload = {
                "deviceId": args.device_id,
                "location": args.location,
                "deviceType": args.device_type,
                "timestamp": utc_timestamp(),
                "status": "ONLINE"
            }
            mqtt_client.publish(status_topic, json.dumps(status_payload), qos=0, retain=False)
            print("Published status heartbeat")
    except KeyboardInterrupt:
        print("Stopping DHT22 serial bridge")
    finally:
        mqtt_client.loop_stop()
        mqtt_client.disconnect()
        serial_connection.close()


if __name__ == "__main__":
    main()