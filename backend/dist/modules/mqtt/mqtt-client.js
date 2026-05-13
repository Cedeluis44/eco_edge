"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MQTTManager = void 0;
const mqtt_1 = __importDefault(require("mqtt"));
const client_1 = require("@prisma/client");
const logger_1 = require("../../shared/logger/logger");
const telemetry_1 = require("../../shared/schemas/telemetry");
class MQTTManager {
    options;
    client = null;
    state = "disabled";
    constructor(options) {
        this.options = options;
    }
    getState() {
        return this.state;
    }
    start() {
        if (!this.options.env.mqttEnabled) {
            this.state = "disabled";
            logger_1.logger.warn("MQTT is disabled by configuration");
            return;
        }
        this.state = "connecting";
        this.client = mqtt_1.default.connect(this.options.env.mqttUrl, {
            clientId: this.options.env.mqttClientId,
            reconnectPeriod: 3000
        });
        this.client.on("connect", () => {
            this.state = "connected";
            logger_1.logger.info("Connected to MQTT broker", { url: this.options.env.mqttUrl });
            this.subscribeToTopics();
        });
        this.client.on("message", (topic, payload) => {
            void this.handleMessage(topic, payload.toString());
        });
        this.client.on("error", (error) => {
            this.state = "error";
            logger_1.logger.error("MQTT error", error);
        });
        this.client.on("close", () => {
            this.state = "closed";
            logger_1.logger.warn("MQTT connection closed");
        });
    }
    async stop() {
        if (!this.client) {
            return;
        }
        await new Promise((resolve) => {
            this.client?.end(false, {}, () => resolve());
        });
        this.client = null;
        this.state = "closed";
    }
    subscribeToTopics() {
        const topics = [
            this.options.env.mqttTopics.processed,
            this.options.env.mqttTopics.alerts,
            this.options.env.mqttTopics.status
        ];
        topics.forEach((topic) => {
            this.client?.subscribe(topic, (error) => {
                if (error) {
                    logger_1.logger.error("Failed to subscribe to MQTT topic", { topic, error });
                    return;
                }
                logger_1.logger.info("Subscribed to MQTT topic", { topic });
            });
        });
    }
    async handleMessage(topic, rawPayload) {
        let payload = rawPayload;
        try {
            payload = JSON.parse(rawPayload);
        }
        catch {
            logger_1.logger.warn("Received non-JSON MQTT payload", { topic, rawPayload });
        }
        logger_1.logger.info("Received MQTT message", { topic });
        if (topic.includes("/processed")) {
            const parsed = telemetry_1.processedReadingPayloadSchema.safeParse(payload);
            if (parsed.success) {
                await this.options.telemetryService.ingestProcessedReading(parsed.data, client_1.ReadingSource.EDGE_PROCESSED);
            }
            else {
                logger_1.logger.warn("Invalid processed MQTT payload", parsed.error.flatten());
            }
            this.options.io.emit("reading:new", {
                topic,
                payload
            });
            return;
        }
        if (topic.includes("/alerts")) {
            const parsed = telemetry_1.alertEventPayloadSchema.safeParse(payload);
            if (parsed.success) {
                await this.options.telemetryService.ingestAlertEvent(parsed.data);
            }
            else {
                logger_1.logger.warn("Invalid alert MQTT payload", parsed.error.flatten());
            }
            this.options.io.emit("alert:new", {
                topic,
                payload
            });
            return;
        }
        if (topic.includes("/status")) {
            const parsed = telemetry_1.statusEventPayloadSchema.safeParse(payload);
            if (parsed.success) {
                await this.options.telemetryService.ingestStatusEvent(parsed.data);
            }
            else {
                logger_1.logger.warn("Invalid status MQTT payload", parsed.error.flatten());
            }
            this.options.io.emit("device:status", {
                topic,
                payload
            });
        }
    }
}
exports.MQTTManager = MQTTManager;
