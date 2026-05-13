"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
const zod_1 = require("zod");
dotenv_1.default.config();
const envSchema = zod_1.z.object({
    PORT: zod_1.z.coerce.number().int().positive().default(4000),
    CLIENT_ORIGIN: zod_1.z
        .string()
        .default("http://localhost:5173,http://127.0.0.1:5173")
        .transform((value) => value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)),
    DATABASE_URL: zod_1.z.string().optional(),
    MQTT_ENABLED: zod_1.z
        .enum(["true", "false"])
        .default("true")
        .transform((value) => value === "true"),
    MQTT_URL: zod_1.z.string().default("mqtt://localhost:1883"),
    MQTT_CLIENT_ID: zod_1.z.string().default("ecoedge-backend"),
    MQTT_TOPIC_PROCESSED: zod_1.z.string().default("ecoedge/campus/node/+/processed"),
    MQTT_TOPIC_ALERTS: zod_1.z.string().default("ecoedge/campus/node/+/alerts"),
    MQTT_TOPIC_STATUS: zod_1.z.string().default("ecoedge/campus/node/+/status")
});
const parsedEnv = envSchema.parse(process.env);
exports.env = {
    port: parsedEnv.PORT,
    clientOrigins: parsedEnv.CLIENT_ORIGIN,
    databaseUrl: parsedEnv.DATABASE_URL,
    mqttEnabled: parsedEnv.MQTT_ENABLED,
    mqttUrl: parsedEnv.MQTT_URL,
    mqttClientId: parsedEnv.MQTT_CLIENT_ID,
    mqttTopics: {
        processed: parsedEnv.MQTT_TOPIC_PROCESSED,
        alerts: parsedEnv.MQTT_TOPIC_ALERTS,
        status: parsedEnv.MQTT_TOPIC_STATUS
    }
};
