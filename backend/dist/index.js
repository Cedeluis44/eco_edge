"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = require("http");
const app_1 = require("./app");
const mqtt_client_1 = require("./modules/mqtt/mqtt-client");
const readings_service_1 = require("./modules/readings/readings.service");
const socket_server_1 = require("./modules/realtime/socket-server");
const prisma_1 = require("./shared/db/prisma");
const config_1 = require("./shared/env/config");
const logger_1 = require("./shared/logger/logger");
async function main() {
    const prisma = (0, prisma_1.getPrismaClient)(config_1.env.databaseUrl);
    const telemetryService = new readings_service_1.TelemetryService(prisma);
    const placeholderServer = (0, http_1.createServer)();
    const io = (0, socket_server_1.createSocketServer)(placeholderServer, config_1.env.clientOrigins);
    const mqttManager = new mqtt_client_1.MQTTManager({ env: config_1.env, io, telemetryService });
    const app = (0, app_1.createApp)({ env: config_1.env, mqttManager, prisma, telemetryService, io });
    const server = (0, http_1.createServer)(app);
    io.attach(server, {
        cors: {
            origin: config_1.env.clientOrigins,
            methods: ["GET", "POST"]
        }
    });
    mqttManager.start();
    server.listen(config_1.env.port, () => {
        logger_1.logger.info(`EcoEdge backend listening on port ${config_1.env.port}`);
    });
    const shutdown = async () => {
        logger_1.logger.warn("Shutting down EcoEdge backend");
        await mqttManager.stop();
        await (0, prisma_1.disconnectPrisma)();
        io.close();
        server.close(() => {
            process.exit(0);
        });
    };
    process.on("SIGINT", () => {
        void shutdown();
    });
    process.on("SIGTERM", () => {
        void shutdown();
    });
}
void main();
