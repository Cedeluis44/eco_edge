import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGIN: z
    .string()
    .default("http://localhost:5173,http://127.0.0.1:5173")
    .transform((value) =>
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    ),
  DATABASE_URL: z.string().optional(),
  MQTT_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  MQTT_URL: z.string().default("mqtt://localhost:1883"),
  MQTT_CLIENT_ID: z.string().default("ecoedge-backend"),
  MQTT_TOPIC_PROCESSED: z.string().default("ecoedge/campus/node/+/processed"),
  MQTT_TOPIC_ALERTS: z.string().default("ecoedge/campus/node/+/alerts"),
  MQTT_TOPIC_STATUS: z.string().default("ecoedge/campus/node/+/status")
});

const parsedEnv = envSchema.parse(process.env);

export const env = {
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
} as const;

export type Env = typeof env;