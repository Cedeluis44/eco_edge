"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSocketServer = createSocketServer;
const socket_io_1 = require("socket.io");
function createSocketServer(server, clientOrigins) {
    const io = new socket_io_1.Server(server, {
        cors: {
            origin: clientOrigins,
            methods: ["GET", "POST"]
        }
    });
    io.on("connection", (socket) => {
        socket.emit("system:ready", {
            connectedAt: new Date().toISOString(),
            message: "EcoEdge realtime channel connected"
        });
    });
    return io;
}
