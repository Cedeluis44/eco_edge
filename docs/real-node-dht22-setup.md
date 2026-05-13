# Real Node Setup: DHT22 + Arduino Mega + Raspberry Pi

This guide describes the physical and software setup for the final EcoEdge presentation using a real DHT22 / AM2302 sensor.

## 1. Recommended Topology

Use the hardware in this chain:

`DHT22 -> Arduino Mega -> USB serial -> Raspberry Pi -> MQTT -> EcoEdge backend -> dashboard`

Why this topology is recommended:

- the Arduino Mega handles the low-level sensor read
- the Raspberry Pi acts as the edge gateway and performs lightweight local processing before MQTT publication
- the current backend already accepts MQTT payloads in the right format
- the dashboard can show the real node without changing the API contract

## 2. Real Node Identity

The backend seed now includes a dedicated physical node:

- `deviceId`: `node-real-dht22-01`
- `name`: `Real Node`
- `location`: `Physical Station`
- `deviceType`: `RASPBERRY_PI`

This node is configured only for:

- `temperature`
- `humidity`

## 3. Wiring The 3-Pin DHT22 Module

If your DHT22 / AM2302 is a 3-pin module, you usually do **not** need an external resistor because the pull-up is already on the module.

Pins are usually labeled:

- `VCC`
- `DATA` or `OUT`
- `GND`

Connect it like this:

- `VCC` -> Arduino Mega `5V`
- `DATA` -> Arduino Mega digital pin `2`
- `GND` -> Arduino Mega `GND`

### Do You Need The Breadboard?

Not strictly.

If the 3-pin module has stable header pins and you can connect it safely with jumper wires, you can wire it directly to the Arduino Mega.

Use the breadboard if:

- the module pins are loose or awkward to connect
- you want a cleaner, safer demo setup
- you need to secure the sensor in a fixed position

For the final presentation, using the breadboard is recommended because it makes the circuit cleaner and less fragile.

## 4. Arduino Mega Firmware

Upload the sketch in:

- `hardware/arduino-mega-dht22/arduino_mega_dht22.ino`

Requirements in Arduino IDE:

- install `DHT sensor library` by Adafruit

What the sketch does:

- reads temperature and humidity every 5 seconds
- prints a single JSON line over serial

Example serial payload:

```json
{"temperature":24.31,"humidity":58.42}
```

## 5. Raspberry Pi Bridge

Install dependencies on the Raspberry Pi:

```bash
python3 -m pip install -r hardware/raspberry-pi/requirements.txt
```

Verify the Arduino port:

```bash
ls /dev/ttyACM*
```

Run the bridge:

```bash
python3 hardware/raspberry-pi/dht22_serial_bridge.py \
  --serial-port /dev/ttyACM0 \
  --mqtt-host <IP_DEL_EQUIPO_CON_MOSQUITTO> \
  --api-base-url http://<IP_DEL_EQUIPO_CON_BACKEND>:4000
```

If the backend and Mosquitto run on your laptop, replace `<IP_DEL_EQUIPO_CON_MOSQUITTO>` with your laptop IP on the local network.

The bridge now refreshes the real node configuration from the backend and uses `samplingIntervalSec` as the effective publish interval for the dashboard pipeline.

The physical edge path now does basic local processing on the Raspberry Pi before publishing:

- keeps a rolling raw-sample window in memory
- applies a short moving average to smooth the published temperature and humidity values
- computes `temperatureAvg1m` and `humidityAvg1m` from the local rolling window
- emits `ANOMALY` alerts when a sample deviates strongly from the recent local baseline

Important behavior:

- the Arduino sketch still reads the DHT22 every 5 seconds
- the Raspberry Pi bridge decides when to forward a reading to MQTT
- because temperature and humidity come from the same physical sample, the bridge uses the smallest configured `samplingIntervalSec` between those two metrics
- if you change `Sample (s)` in the dashboard and save it, the bridge applies the new value automatically on its next config refresh cycle
- threshold alerts remain authoritative in the backend, so the dashboard thresholds and persistence logic stay centralized

The bridge publishes to:

- `ecoedge/campus/node/node-real-dht22-01/processed`
- `ecoedge/campus/node/node-real-dht22-01/status`

## 6. Backend And Dashboard Steps

1. Start the stack from the project root:

```powershell
yarn demo
```

2. Rerun the seed so the real node exists in the database:

```powershell
yarn --cwd backend seed
```

3. Keep the frontend open.

4. Start the Raspberry Pi bridge.

5. Verify that the dashboard shows the node `Real Node` and that temperature / humidity begin updating.

## 7. Notes For The Presentation

- only temperature and humidity are real in this stage
- light and air quality remain without data until those sensors are integrated
- the backend still stores the real readings the same way as the simulated ones
- the pipeline remains identical: sensor -> edge -> MQTT -> backend -> PostgreSQL -> dashboard

## 8. Quick Verification Commands

From the machine running the backend:

```powershell
Invoke-RestMethod -Uri "http://localhost:4000/api/health"
Invoke-RestMethod -Uri "http://localhost:4000/api/readings/latest"
Invoke-RestMethod -Uri "http://localhost:4000/api/readings/history?deviceCode=node-real-dht22-01&metric=temperature&limit=10"
```