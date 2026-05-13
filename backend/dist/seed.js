"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
const sensorTypes = [
    {
        code: "temperature",
        name: "Temperature",
        unit: "C",
        minThreshold: 18,
        maxThreshold: 28
    },
    {
        code: "humidity",
        name: "Humidity",
        unit: "%",
        minThreshold: 35,
        maxThreshold: 70
    },
    {
        code: "light",
        name: "Light Intensity",
        unit: "lux",
        minThreshold: 100,
        maxThreshold: 900
    },
    {
        code: "airQuality",
        name: "Air Quality",
        unit: "ppm",
        minThreshold: 350,
        maxThreshold: 900
    }
];
const devices = [
    {
        deviceCode: "node-library-01",
        name: "Library Node 01",
        location: "Central Library",
        deviceType: client_1.DeviceType.SIMULATOR,
        status: client_1.DeviceStatus.ONLINE,
        thresholds: {
            temperature: { min: 19, max: 27 },
            humidity: { min: 40, max: 65 },
            light: { min: 150, max: 600 },
            airQuality: { min: 350, max: 850 }
        }
    },
    {
        deviceCode: "node-lab-01",
        name: "Lab Node 01",
        location: "Innovation Lab",
        deviceType: client_1.DeviceType.SIMULATOR,
        status: client_1.DeviceStatus.ONLINE,
        thresholds: {
            temperature: { min: 18, max: 26 },
            humidity: { min: 35, max: 60 },
            light: { min: 200, max: 750 },
            airQuality: { min: 350, max: 780 }
        }
    },
    {
        deviceCode: "node-real-dht22-01",
        name: "Real Node",
        location: "Physical Station",
        deviceType: client_1.DeviceType.RASPBERRY_PI,
        status: client_1.DeviceStatus.UNKNOWN,
        thresholds: {
            temperature: { min: 18, max: 28 },
            humidity: { min: 35, max: 70 }
        }
    }
];
async function main() {
    const sensorTypeByCode = new Map();
    for (const sensorType of sensorTypes) {
        const record = await prisma.sensorType.upsert({
            where: { code: sensorType.code },
            update: {
                name: sensorType.name,
                unit: sensorType.unit,
                minThreshold: sensorType.minThreshold,
                maxThreshold: sensorType.maxThreshold
            },
            create: sensorType
        });
        sensorTypeByCode.set(sensorType.code, record.id);
    }
    for (const device of devices) {
        const record = await prisma.device.upsert({
            where: { deviceCode: device.deviceCode },
            update: {
                name: device.name,
                location: device.location,
                deviceType: device.deviceType,
                status: device.status
            },
            create: {
                deviceCode: device.deviceCode,
                name: device.name,
                location: device.location,
                deviceType: device.deviceType,
                status: device.status
            }
        });
        await prisma.deviceLastState.upsert({
            where: { deviceId: record.id },
            update: {
                status: record.status,
                lastSeenAt: new Date()
            },
            create: {
                deviceId: record.id,
                status: record.status,
                lastSeenAt: new Date()
            }
        });
        for (const [metric, thresholds] of Object.entries(device.thresholds)) {
            const sensorTypeId = sensorTypeByCode.get(metric);
            if (!sensorTypeId) {
                continue;
            }
            await prisma.deviceSensorConfig.upsert({
                where: {
                    deviceId_sensorTypeId: {
                        deviceId: record.id,
                        sensorTypeId
                    }
                },
                update: {
                    minThreshold: thresholds.min,
                    maxThreshold: thresholds.max,
                    samplingIntervalSec: 5,
                    alertsEnabled: true
                },
                create: {
                    deviceId: record.id,
                    sensorTypeId,
                    minThreshold: thresholds.min,
                    maxThreshold: thresholds.max,
                    samplingIntervalSec: 5,
                    alertsEnabled: true
                }
            });
        }
    }
    console.log("EcoEdge seed completed successfully.");
}
main()
    .catch((error) => {
    console.error("EcoEdge seed failed", error);
    process.exitCode = 1;
})
    .finally(async () => {
    await prisma.$disconnect();
});
