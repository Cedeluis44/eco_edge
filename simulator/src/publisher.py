from __future__ import annotations

import argparse
import json
import time
from pathlib import Path
from urllib.parse import urlparse

import paho.mqtt.client as mqtt

from generator import build_payload, build_status_payload


def load_json(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def create_client(mqtt_url: str, client_id: str) -> mqtt.Client:
    parsed = urlparse(mqtt_url)
    host = parsed.hostname or "localhost"
    port = parsed.port or 1883

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=client_id)
    client.connect(host, port, keepalive=30)
    client.loop_start()
    return client


def publish_once(client: mqtt.Client | None, config: dict, profile: dict, tick: int, dry_run: bool) -> None:
    processed_template = config["mqtt"]["processedTopicTemplate"]
    alerts_template = config["mqtt"]["alertsTopicTemplate"]
    status_template = config["mqtt"]["statusTopicTemplate"]

    for device in config["devices"]:
        payload = build_payload(config, profile, device, tick)
        processed_topic = processed_template.format(deviceId=device["deviceId"])

        if dry_run:
            print(json.dumps({"topic": processed_topic, "payload": payload}, indent=2))
        else:
            client.publish(processed_topic, json.dumps(payload), qos=0, retain=False)
            print(f"Published processed payload to {processed_topic}")

        if payload["alerts"]:
            alerts_topic = alerts_template.format(deviceId=device["deviceId"])
            alerts_payload = {
                "deviceId": payload["deviceId"],
                "location": payload["location"],
                "deviceType": payload["deviceType"],
                "timestamp": payload["timestamp"],
                "alerts": payload["alerts"]
            }
            if dry_run:
                print(json.dumps({"topic": alerts_topic, "payload": alerts_payload}, indent=2))
            else:
                client.publish(alerts_topic, json.dumps(alerts_payload), qos=0, retain=False)
                print(f"Published alert payload to {alerts_topic}")

        if tick % int(config.get("statusEvery", 3)) == 0:
            status_payload = build_status_payload(device)
            status_topic = status_template.format(deviceId=device["deviceId"])
            if dry_run:
                print(json.dumps({"topic": status_topic, "payload": status_payload}, indent=2))
            else:
                client.publish(status_topic, json.dumps(status_payload), qos=0, retain=False)
                print(f"Published status payload to {status_topic}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="EcoEdge MQTT simulator")
    parser.add_argument(
        "--config",
        default=str(Path(__file__).resolve().parents[1] / "configs" / "default.json"),
        help="Path to simulator config JSON"
    )
    parser.add_argument(
        "--profile",
        default=str(Path(__file__).resolve().parents[1] / "profiles" / "campus_day.json"),
        help="Path to scenario profile JSON"
    )
    parser.add_argument("--count", type=int, default=0, help="Number of publish cycles. 0 means infinite.")
    parser.add_argument("--dry-run", action="store_true", help="Print payloads instead of publishing to MQTT.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    config = load_json(Path(args.config))
    profile = load_json(Path(args.profile))
    interval = float(config.get("publishIntervalSec", 5))
    client = None if args.dry_run else create_client(config["mqtt"]["url"], config["mqtt"]["clientId"])

    try:
        tick = 1
        while args.count == 0 or tick <= args.count:
            publish_once(client, config, profile, tick, args.dry_run)
            tick += 1
            if args.count != 0 and tick > args.count:
                break
            time.sleep(interval)
    finally:
        if client is not None:
            client.loop_stop()
            client.disconnect()


if __name__ == "__main__":
    main()