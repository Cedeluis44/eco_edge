# EcoEdge Architecture Draft

## 1. Objective

EcoEdge will be implemented as an environmental monitoring platform for campus spaces with four core capabilities:

- acquisition of environmental data from sensors
- local edge processing before transmission
- real-time monitoring and alerting in a web dashboard
- historical persistence in a traditional relational database

This design is aligned with the project proposal:

- ESP32 as sensor node
- Raspberry Pi as edge aggregator/processor
- MQTT with Mosquitto as communication layer
- backend API for storage and dashboard delivery
- React frontend for real-time and historical visualization
- PostgreSQL as the traditional database

## 2. High-Level Architecture

```mermaid
flowchart LR
    A[Environmental Sensors\nTemperature Humidity Light Air Quality] --> B[ESP32 Node]
    B --> C[Raspberry Pi Edge Processor]
    C --> D[MQTT Broker\nMosquitto]
    D --> E[Backend API\nNode.js + Express]
    E --> F[(PostgreSQL)]
    E --> G[WebSocket Gateway]
    G --> H[React Dashboard]
    E --> H
```

## 3. Logical Layers

### 3.1 Sensing Layer

Responsible for collecting raw environmental measurements.

- temperature and humidity: BME280 or DHT22
- light intensity: BH1750 or photoresistor
- air quality: MQ-135 or PMS5003

Each sensor node should identify:

- `device_id`
- `location`
- `sensor_type`
- `timestamp`

### 3.2 Edge Layer

Responsible for local processing before sending data upstream.

Recommended responsibilities:

- read raw sensor values
- filter noise using moving average or median filter
- detect threshold violations
- compute lightweight anomaly detection with z-score or deviation from rolling mean
- aggregate recent values into small summaries
- publish processed payloads and alerts via MQTT

This layer can run in two forms:

- real deployment: Raspberry Pi + ESP32
- demo-safe mode: Python simulator that mimics processed edge output

### 3.3 Communication Layer

MQTT will be used between edge devices and the backend.

Broker:

- Mosquitto

Why MQTT fits the proposal:

- low overhead for embedded devices
- publish/subscribe pattern matches sensor network behavior
- simple separation of producers and consumers
- good for unreliable or constrained networks

### 3.4 Backend Layer

Responsible for:

- subscribing to MQTT topics
- validating processed payloads
- storing readings and alerts in PostgreSQL
- exposing REST API for historical queries and configuration
- broadcasting live updates to the frontend via WebSocket

Recommended stack:

- Node.js
- Express
- `mqtt` client library
- `socket.io`
- Prisma ORM

### 3.5 Presentation Layer

React dashboard with two data modes:

- live mode via WebSocket
- historical mode via REST API

Main views:

- dashboard overview
- historical analytics
- alerts panel
- device/configuration panel

## 4. End-to-End Data Flow

1. Sensors capture raw environmental values.
2. ESP32 sends raw readings to the local edge processor or publishes them directly when applicable.
3. Raspberry Pi performs filtering, threshold checks, anomaly checks, and small-window aggregation.
4. Edge processor publishes processed metrics and alerts to Mosquitto.
5. Backend subscribes to MQTT topics and receives the processed payload.
6. Backend validates and stores readings in PostgreSQL.
7. Backend stores any generated alert record.
8. Backend emits live events through WebSocket.
9. React dashboard updates cards, charts, and alerts in real time.
10. Historical views query PostgreSQL through REST endpoints.

## 5. MQTT Topic Design

Use a topic hierarchy that makes device ownership and message type explicit.

### 5.1 Recommended Topics

- `ecoedge/campus/node/{deviceId}/raw`
- `ecoedge/campus/node/{deviceId}/processed`
- `ecoedge/campus/node/{deviceId}/alerts`
- `ecoedge/campus/node/{deviceId}/status`

### 5.2 Topic Usage

- `raw`: optional, useful for debugging or comparing raw vs processed input
- `processed`: main topic consumed by the backend
- `alerts`: explicit alarm events from the edge layer
- `status`: heartbeat, online/offline, battery or connectivity state if needed

### 5.3 Example Processed Payload

```json
{
  "deviceId": "node-01",
  "location": "Library Block A",
  "timestamp": "2026-04-27T20:10:00Z",
  "metrics": {
    "temperature": 24.8,
    "humidity": 61.2,
    "light": 320,
    "airQuality": 740
  },
  "aggregates": {
    "temperatureAvg1m": 24.4,
    "humidityAvg1m": 60.7
  },
  "alerts": [
    {
      "metric": "airQuality",
      "type": "threshold",
      "severity": "medium",
      "message": "Air quality exceeded safe limit"
    }
  ]
}
```

## 6. Backend Service Design

Split the backend into small modules.

### 6.1 Suggested Backend Modules

- `mqtt-consumer`
  - subscribes to topics
  - parses incoming payloads
  - forwards data to services

- `reading-service`
  - validates measurements
  - writes historical records
  - updates latest state table

- `alert-service`
  - evaluates and persists alerts
  - normalizes severity and alert types

- `device-service`
  - manages devices, locations, status, and thresholds

- `realtime-gateway`
  - emits `reading:new`, `alert:new`, and `device:status`

- `analytics-service`
  - aggregates history by hour/day
  - prepares chart-friendly responses

## 7. Database Design

PostgreSQL is the recommended persistence layer because the proposal allows PostgreSQL and the course requires a traditional database.

### 7.1 Core Tables

#### `devices`

- `id` UUID primary key
- `device_code` text unique
- `name` text
- `location` text
- `device_type` text
- `status` text
- `created_at` timestamp

#### `sensor_types`

- `id` UUID primary key
- `code` text unique
- `name` text
- `unit` text
- `min_threshold` numeric nullable
- `max_threshold` numeric nullable

#### `device_sensor_configs`

- `id` UUID primary key
- `device_id` UUID foreign key
- `sensor_type_id` UUID foreign key
- `min_threshold` numeric nullable
- `max_threshold` numeric nullable
- `sampling_interval_sec` integer nullable
- `alerts_enabled` boolean default true
- unique pair `device_id + sensor_type_id`

#### `readings`

- `id` UUID primary key
- `device_id` UUID foreign key
- `sensor_type_id` UUID foreign key
- `value` numeric
- `is_anomaly` boolean default false
- `source` text
- `recorded_at` timestamp
- `created_at` timestamp

#### `alerts`

- `id` UUID primary key
- `device_id` UUID foreign key
- `sensor_type_id` UUID foreign key nullable
- `reading_id` UUID foreign key nullable
- `severity` text
- `alert_type` text
- `message` text
- `is_active` boolean default true
- `created_at` timestamp
- `resolved_at` timestamp nullable

#### `device_last_state`

- `device_id` UUID primary key / foreign key
- `last_seen_at` timestamp
- `temperature` numeric nullable
- `humidity` numeric nullable
- `light` numeric nullable
- `air_quality` numeric nullable
- `status` text

### 7.2 Why `device_last_state` matters

This table avoids expensive queries for the dashboard home screen. Historical detail remains in `readings`, but the main screen can load immediately from the latest snapshot.

## 8. REST API Design

These endpoints are enough for the first complete demo.

### 8.1 Devices

- `GET /api/devices`
- `POST /api/devices`
- `PATCH /api/devices/:id`
- `GET /api/devices/:id/state`

### 8.2 Readings

- `GET /api/readings/latest`
- `GET /api/readings/history?deviceId=node-01&metric=temperature&from=...&to=...`
- `GET /api/readings/summary?deviceId=node-01&groupBy=hour&from=...&to=...`

### 8.3 Alerts

- `GET /api/alerts`
- `GET /api/alerts/active`

### 8.4 Configuration

- `GET /api/config/thresholds`
- `PUT /api/config/thresholds/:deviceId`

## 9. Realtime Event Design

The frontend should not subscribe to MQTT directly. The backend should translate incoming MQTT messages into WebSocket events.

### 9.1 Socket Events

- `reading:new`
- `alert:new`
- `device:status`

### 9.2 Frontend Strategy

- initial page load fetches latest state and historical seed data with REST
- WebSocket then applies incremental updates
- if the socket disconnects, the UI falls back to REST refresh on reconnect

## 10. Frontend Information Architecture

### 10.1 Dashboard Overview

Purpose:

- show current environmental conditions
- show live alerts
- show latest update status

Widgets:

- metric cards for temperature, humidity, light, and air quality
- device connection indicator
- alert banner or alert list
- live line chart for recent readings
- latest processed summary

### 10.2 Historical Analytics

Purpose:

- show trends over time
- support the persistence/database part of the demo

Widgets:

- date range filter
- device selector
- metric selector
- line or area chart
- readings table

### 10.3 Alerts View

Purpose:

- show alarm history and severity

Widgets:

- alert table
- severity filters
- timestamps and device labels

### 10.4 Configuration View

Purpose:

- show configurable thresholds and node metadata

Widgets:

- threshold editor
- sampling interval display
- location metadata

## 11. Demo-Safe Deployment Architecture

For a reliable classroom demo, use two input modes.

### 11.1 Mode A: Real Sensor Path

- sensors -> ESP32 -> Raspberry Pi -> Mosquitto -> backend -> frontend

### 11.2 Mode B: Simulator Path

- Python simulator -> Mosquitto -> backend -> frontend

Mode B should always be available even if real hardware fails.

## 12. Deployment Layout

### 12.1 Local Demo Setup

- Mosquitto broker on local machine or Raspberry Pi
- PostgreSQL local or hosted
- backend running locally
- frontend running locally

This is the easiest version for development and testing.

### 12.2 Presentation Setup

- frontend deployed on Vercel or Netlify
- backend deployed on Render or Railway
- PostgreSQL on Neon, Railway, or Supabase Postgres
- Mosquitto local or cloud-accessible broker

If remote MQTT is risky, a fully local demo is safer for class presentation.

## 13. Demo Script Mapping to Proposal

To prove the system matches the proposal, the demo should show these stages:

1. Configure one monitored node and define thresholds.
2. Start sensor feed or simulator feed.
3. Observe live environmental updates in the dashboard.
4. Trigger a threshold violation or anomaly.
5. Show alert generation in real time.
6. Open historical view and confirm the reading was stored in PostgreSQL.
7. Explain that preprocessing happened in the edge layer before storage.

## 14. MVP Scope

If implementation time is limited, build this first:

- one sensor node or one simulator source
- one MQTT broker
- backend subscriber + REST API + WebSocket
- PostgreSQL schema with `devices`, `readings`, `alerts`, `device_last_state`
- React dashboard with live cards, one chart, and alerts list
- historical query by metric and date range

Everything else should be treated as a second phase.

## 15. Recommended Next Design Step

The next concrete task should be defining the project structure in folders and selecting the exact stack for each part:

- `frontend/` React
- `backend/` Express + MQTT + Prisma
- `simulator/` Python publisher for demo-safe data
- optional `edge/` scripts for Raspberry Pi or ESP32 integration notes

After that, the implementation can start with the backend data model and MQTT ingestion path.