import mqtt, { MqttClient } from "mqtt";
import { ReadingSource } from "@prisma/client";
import { Server as SocketIOServer } from "socket.io";

import { Env } from "../../shared/env/config";
import { logger } from "../../shared/logger/logger";
import {
  alertEventPayloadSchema,
  processedReadingPayloadSchema,
  statusEventPayloadSchema
} from "../../shared/schemas/telemetry";
import { TelemetryService } from "../readings/readings.service";

type MQTTState = "disabled" | "connecting" | "connected" | "error" | "closed";

type MQTTManagerOptions = {
  env: Env;
  io: SocketIOServer;
  telemetryService: TelemetryService;
};

export class MQTTManager {
  private client: MqttClient | null = null;

  private state: MQTTState = "disabled";

  constructor(private readonly options: MQTTManagerOptions) {}

  public getState(): MQTTState {
    return this.state;
  }

  public start(): void {
    if (!this.options.env.mqttEnabled) {
      this.state = "disabled";
      logger.warn("MQTT is disabled by configuration");
      return;
    }

    this.state = "connecting";
    this.client = mqtt.connect(this.options.env.mqttUrl, {
      clientId: this.options.env.mqttClientId,
      reconnectPeriod: 3000
    });

    this.client.on("connect", () => {
      this.state = "connected";
      logger.info("Connected to MQTT broker", { url: this.options.env.mqttUrl });
      this.subscribeToTopics();
    });

    this.client.on("message", (topic, payload) => {
      void this.handleMessage(topic, payload.toString());
    });

    this.client.on("error", (error) => {
      this.state = "error";
      logger.error("MQTT error", error);
    });

    this.client.on("close", () => {
      this.state = "closed";
      logger.warn("MQTT connection closed");
    });
  }

  public async stop(): Promise<void> {
    if (!this.client) {
      return;
    }

    await new Promise<void>((resolve) => {
      this.client?.end(false, {}, () => resolve());
    });

    this.client = null;
    this.state = "closed";
  }

  private subscribeToTopics(): void {
    const topics = [
      this.options.env.mqttTopics.processed,
      this.options.env.mqttTopics.alerts,
      this.options.env.mqttTopics.status
    ];

    topics.forEach((topic) => {
      this.client?.subscribe(topic, (error) => {
        if (error) {
          logger.error("Failed to subscribe to MQTT topic", { topic, error });
          return;
        }

        logger.info("Subscribed to MQTT topic", { topic });
      });
    });
  }

  private async handleMessage(topic: string, rawPayload: string): Promise<void> {
    let payload: unknown = rawPayload;

    try {
      payload = JSON.parse(rawPayload);
    } catch {
      logger.warn("Received non-JSON MQTT payload", { topic, rawPayload });
    }

    logger.info("Received MQTT message", { topic });

    if (topic.includes("/processed")) {
      const parsed = processedReadingPayloadSchema.safeParse(payload);
      if (parsed.success) {
        await this.options.telemetryService.ingestProcessedReading(
          parsed.data,
          ReadingSource.EDGE_PROCESSED
        );
      } else {
        logger.warn("Invalid processed MQTT payload", parsed.error.flatten());
      }

      this.options.io.emit("reading:new", {
        topic,
        payload
      });
      return;
    }

    if (topic.includes("/alerts")) {
      const parsed = alertEventPayloadSchema.safeParse(payload);
      if (parsed.success) {
        await this.options.telemetryService.ingestAlertEvent(parsed.data);
      } else {
        logger.warn("Invalid alert MQTT payload", parsed.error.flatten());
      }

      this.options.io.emit("alert:new", {
        topic,
        payload
      });
      return;
    }

    if (topic.includes("/status")) {
      const parsed = statusEventPayloadSchema.safeParse(payload);
      if (parsed.success) {
        await this.options.telemetryService.ingestStatusEvent(parsed.data);
      } else {
        logger.warn("Invalid status MQTT payload", parsed.error.flatten());
      }

      this.options.io.emit("device:status", {
        topic,
        payload
      });
    }
  }
}