import assert from "node:assert/strict";
import test from "node:test";

import { DeviceStatus } from "@prisma/client";

import { getEffectiveStatus, OFFLINE_TIMEOUT_MS } from "../src/shared/utils/response-mappers";

test("getEffectiveStatus returns OFFLINE for stale device timestamps", () => {
  const staleTimestamp = new Date(Date.now() - OFFLINE_TIMEOUT_MS - 1_000);

  const status = getEffectiveStatus(DeviceStatus.ONLINE, staleTimestamp);

  assert.equal(status, DeviceStatus.OFFLINE);
});

test("getEffectiveStatus preserves current status for recent timestamps", () => {
  const recentTimestamp = new Date(Date.now() - 5_000);

  const status = getEffectiveStatus(DeviceStatus.DEGRADED, recentTimestamp);

  assert.equal(status, DeviceStatus.DEGRADED);
});