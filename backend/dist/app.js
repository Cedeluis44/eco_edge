"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const alerts_routes_1 = require("./modules/alerts/alerts.routes");
const devices_routes_1 = require("./modules/devices/devices.routes");
const readings_routes_1 = require("./modules/readings/readings.routes");
function createApp({ env, mqttManager, prisma, telemetryService, io }) {
    const app = (0, express_1.default)();
    app.use((0, cors_1.default)({
        origin: env.clientOrigins
    }));
    app.use(express_1.default.json());
    app.get("/api/health", (_request, response) => {
        response.json({
            status: "ok",
            timestamp: new Date().toISOString(),
            services: {
                api: "ready",
                database: prisma ? "configured" : "missing-env",
                mqtt: mqttManager.getState()
            }
        });
    });
    app.use("/api/devices", (0, devices_routes_1.createDevicesRouter)({ prisma }));
    app.use("/api/readings", (0, readings_routes_1.createReadingsRouter)({ prisma, telemetryService }));
    app.use("/api/alerts", (0, alerts_routes_1.createAlertsRouter)({ prisma, io }));
    return app;
}
