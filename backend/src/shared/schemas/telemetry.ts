import { AlertSeverity, AlertType, DeviceStatus, DeviceType } from "@prisma/client";
import { z } from "zod";

const finiteNumberSchema = z.number().finite();

export const processedAlertSchema = z.object({
  metric: z.string().min(1).optional(),
  type: z.nativeEnum(AlertType).catch(AlertType.THRESHOLD),
  severity: z.nativeEnum(AlertSeverity).catch(AlertSeverity.MEDIUM),
  message: z.string().min(1)
});

export const processedReadingPayloadSchema = z.object({
  deviceId: z.string().min(1),
  location: z.string().min(1).default("Unknown location"),
  deviceType: z.nativeEnum(DeviceType).optional(),
  timestamp: z.string().datetime(),
  metrics: z.record(z.string(), finiteNumberSchema),
  aggregates: z.record(z.string(), finiteNumberSchema).optional(),
  alerts: z.array(processedAlertSchema).default([])
});

export const alertEventPayloadSchema = z.object({
  deviceId: z.string().min(1),
  location: z.string().min(1).default("Unknown location"),
  deviceType: z.nativeEnum(DeviceType).optional(),
  timestamp: z.string().datetime(),
  alerts: z.array(processedAlertSchema).min(1)
});

export const statusEventPayloadSchema = z.object({
  deviceId: z.string().min(1),
  location: z.string().min(1).default("Unknown location"),
  deviceType: z.nativeEnum(DeviceType).optional(),
  timestamp: z.string().datetime(),
  status: z.nativeEnum(DeviceStatus).catch(DeviceStatus.UNKNOWN)
});

export type ProcessedReadingPayload = z.infer<typeof processedReadingPayloadSchema>;
export type AlertEventPayload = z.infer<typeof alertEventPayloadSchema>;
export type StatusEventPayload = z.infer<typeof statusEventPayloadSchema>;