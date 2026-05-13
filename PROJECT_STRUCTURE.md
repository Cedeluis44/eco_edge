# EcoEdge Project Structure

## 1. Goal of This Structure

This workspace is organized to support the first working version of EcoEdge using simulated environmental data instead of physical sensors.

The immediate objective is to make these flows work end to end:

- simulator generates environmental data
- backend receives or consumes that data
- backend stores readings in PostgreSQL
- backend pushes real-time updates to the frontend
- frontend shows live values, alerts, and historical trends

## 2. Root Structure

```text
eco_edge/
  frontend/
  backend/
  simulator/
  infra/
  docs/
  ARCHITECTURE.md
  PROJECT_STRUCTURE.md
  Project_Proposal__EcoEdge.pdf
```

## 3. Folder-by-Folder Design

### `frontend/`

Contains the React application for the dashboard.

Purpose:

- display live environmental metrics
- show alert state in real time
- query historical data from the backend
- expose a simple configuration view for the demo

Recommended internal structure:

```text
frontend/
  src/
    app/
    components/
    features/
    services/
    styles/
    types/
```

#### `frontend/src/app/`

Application shell and routing.

Suggested files later:

- `App.tsx`
- `routes.tsx`
- `providers.tsx`

#### `frontend/src/components/`

Reusable UI pieces shared across features.

Examples:

- metric cards
- charts container
- alert badge
- device status indicator
- layout wrapper

#### `frontend/src/features/`

Feature-oriented UI modules.

Recommended feature folders:

```text
frontend/src/features/
  dashboard/
  history/
  alerts/
  devices/
```

Responsibilities:

- `dashboard/`: current state, latest readings, live charts
- `history/`: range queries, charts, readings table
- `alerts/`: active and historical alerts
- `devices/`: node metadata and threshold settings

#### `frontend/src/services/`

All communication with the backend.

Recommended files later:

- `api.ts`
- `socket.ts`
- `queries.ts`

#### `frontend/src/styles/`

Global theme, CSS variables, layout tokens, and chart styling.

#### `frontend/src/types/`

Shared frontend TypeScript types.

Examples:

- `Reading`
- `Alert`
- `DeviceState`

### `backend/`

Contains the API, MQTT consumer, WebSocket gateway, and database integration.

Purpose:

- subscribe to MQTT topics
- validate incoming simulated payloads
- store data in PostgreSQL
- expose historical queries through REST
- broadcast real-time updates through Socket.IO

Recommended internal structure:

```text
backend/
  src/
    modules/
    shared/
  prisma/
```

#### `backend/src/modules/`

Feature-based backend modules.

Recommended module folders:

```text
backend/src/modules/
  devices/
  readings/
  alerts/
  mqtt/
  realtime/
  analytics/
  config/
```

Responsibilities:

- `devices/`: CRUD for nodes, status, metadata
- `readings/`: validation and persistence of metrics
- `alerts/`: persistence and alert derivation rules
- `mqtt/`: subscriptions and topic handlers
- `realtime/`: Socket.IO event emission
- `analytics/`: historical aggregation by time window
- `config/`: threshold and demo configuration

#### `backend/src/shared/`

Cross-cutting technical code.

Suggested folders later:

```text
backend/src/shared/
  db/
  env/
  logger/
  schemas/
  utils/
```

Responsibilities:

- database client
- environment variable parsing
- payload schemas with validation
- utility functions for timestamps and calculations

#### `backend/prisma/`

Database schema and migrations.

Suggested files later:

- `schema.prisma`
- migration folders
- optional seed script

### `simulator/`

Contains the data generator that replaces the physical sensor pipeline for now.

Purpose:

- generate realistic campus environment readings
- simulate normal behavior and anomalies
- publish messages to MQTT topics
- guarantee a stable demo even without real hardware

Recommended internal structure:

```text
simulator/
  configs/
  profiles/
  src/
```

Recommended files later:

- `src/publisher.py`
- `src/generator.py`
- `src/scenarios.py`
- `configs/default.json`
- `profiles/campus_day.json`

Responsibilities:

- `generator.py`: create realistic metric values over time
- `scenarios.py`: define normal, warning, and anomaly cases
- `publisher.py`: send MQTT payloads on an interval
- `configs/`: broker URL, device IDs, publish rate
- `profiles/`: patterns like classroom, library, lab, night mode

### `infra/`

Contains infrastructure and local setup artifacts.

Purpose:

- document or script local services required for the demo
- centralize environment and deployment support files

Recommended contents later:

- Mosquitto configuration
- local Docker Compose files if used later
- sample `.env` templates
- deployment notes for Render/Vercel/PostgreSQL

### `docs/`

Contains supporting design and presentation material.

Suggested documents later:

- API contract
- MQTT topic contract
- demo script
- SQL schema notes
- testing checklist

## 4. Simulator-First Data Pipeline

Since physical sensors are not available yet, the first complete implementation should use this path:

```text
simulator -> Mosquitto -> backend -> PostgreSQL -> frontend
                                 -> WebSocket -> frontend
```

This approach still proves all major proposal requirements except the final hardware integration.

What it already validates:

- acquisition of environmental data
- message transport through MQTT
- backend ingestion and persistence
- real-time dashboard updates
- historical database queries
- alert generation and visualization

## 5. Recommended Simulator Behavior

The simulator should emulate one or two campus nodes.

Minimum set of metrics:

- temperature
- humidity
- light
- air quality

Minimum scenarios:

- normal operation
- gradual warming during occupancy
- poor air quality spike
- sudden anomalous reading

Recommended demo nodes:

- `node-library-01`
- `node-lab-01`

Each published payload should include:

- device identifier
- location
- timestamp
- metrics object
- optional aggregate fields
- optional alert list

## 6. Recommended Module Startup Order

Build in this order so the first demo arrives quickly.

1. `simulator/`
   - generate data
   - publish to MQTT

2. `backend/src/modules/mqtt/`
   - subscribe to topics
   - log incoming payloads

3. `backend/prisma/`
   - create schema
   - persist readings and alerts

4. `backend/src/modules/realtime/`
   - emit live events to the client

5. `frontend/src/features/dashboard/`
   - show current values and live updates

6. `frontend/src/features/history/`
   - query historical values from PostgreSQL through the API

## 7. Exact Project Skeleton to Build Next

This is the concrete structure I recommend using for implementation.

```text
eco_edge/
  frontend/
    src/
      app/
      components/
      features/
        dashboard/
        history/
        alerts/
        devices/
      services/
      styles/
      types/
  backend/
    src/
      modules/
        devices/
        readings/
        alerts/
        mqtt/
        realtime/
        analytics/
        config/
      shared/
        db/
        env/
        logger/
        schemas/
        utils/
    prisma/
  simulator/
    configs/
    profiles/
    src/
  infra/
  docs/
```

## 8. Stack Selection for This Structure

To avoid drift, these should now be treated as fixed for the first implementation:

- frontend: React
- backend: Node.js + Express
- realtime to frontend: Socket.IO
- transport from simulator: MQTT
- broker: Mosquitto
- database: PostgreSQL
- simulator language: Python

## 9. Why This Structure Fits the Demo

This layout supports the current project reality:

- hardware is not stable yet
- the proposal still requires edge-style acquisition and real-time flow
- the demo needs persistence and visual proof

Using a simulator now does not weaken the demo if the architecture stays identical to the real hardware path. Later, the simulator can simply be replaced by the ESP32 or Raspberry Pi publisher.

## 10. Next Concrete Step

After the folder structure is accepted, the next implementation artifact should be one of these two:

- `backend/prisma/schema.prisma` to lock the database model
- `docs/api-contract.md` to lock the payload and endpoint contracts

The best next move is the database schema, because every other module depends on it.