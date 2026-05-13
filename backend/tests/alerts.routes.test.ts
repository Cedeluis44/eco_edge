import assert from "node:assert/strict";
import test from "node:test";

import express from "express";
import request from "supertest";
import { AlertSeverity, AlertType, DeviceType } from "@prisma/client";

import { createAlertsRouter } from "../src/modules/alerts/alerts.routes";

test("GET /api/alerts/anomalies/realtime filters for physical-node anomalies", async () => {
  let capturedArgs: { where: unknown; take: number } | null = null;

  const prisma = {
    alert: {
      findMany: async (args: { where: unknown; take: number }) => {
        capturedArgs = args;
        return [
          {
            id: "alert-1",
            deviceId: "device-1",
            sensorTypeId: "sensor-1",
            readingId: "reading-1",
            severity: AlertSeverity.MEDIUM,
            alertType: AlertType.ANOMALY,
            message: "temperature deviates from the recent edge baseline at Physical Station",
            isActive: true,
            createdAt: new Date("2026-05-12T10:00:00.000Z"),
            resolvedAt: null,
            device: {
              id: "device-1",
              deviceCode: "node-real-dht22-01",
              name: "Real Node",
              location: "Physical Station",
              deviceType: DeviceType.RASPBERRY_PI,
              status: "ONLINE",
              createdAt: new Date("2026-05-12T09:00:00.000Z"),
              updatedAt: new Date("2026-05-12T10:00:00.000Z")
            },
            sensorType: {
              id: "sensor-1",
              code: "temperature",
              name: "Temperature",
              unit: "C",
              minThreshold: null,
              maxThreshold: null,
              createdAt: new Date("2026-05-12T09:00:00.000Z"),
              updatedAt: new Date("2026-05-12T09:00:00.000Z")
            },
            reading: null
          }
        ];
      }
    }
  } as any;

  const app = express();
  app.use("/api/alerts", createAlertsRouter({ prisma, io: { emit() {} } as any }));

  const response = await request(app)
    .get("/api/alerts/anomalies/realtime")
    .query({ deviceCode: "node-real-dht22-01", limit: "20" });

  assert.equal(response.status, 200);
  assert.equal(response.body.items.length, 1);
  assert.equal(response.body.items[0].metric, "temperature");
  assert.ok(capturedArgs);
  assert.deepEqual(capturedArgs.where, {
    device: {
      deviceCode: "node-real-dht22-01",
      deviceType: "RASPBERRY_PI"
    },
    alertType: AlertType.ANOMALY
  });
  assert.equal(capturedArgs.take, 20);
});

test("GET /api/alerts/anomalies/realtime returns 503 when database is unavailable", async () => {
  const app = express();
  app.use("/api/alerts", createAlertsRouter({ prisma: null, io: { emit() {} } as any }));

  const response = await request(app).get("/api/alerts/anomalies/realtime");

  assert.equal(response.status, 503);
  assert.equal(response.body.message, "Database is not configured.");
});