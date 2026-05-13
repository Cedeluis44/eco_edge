import { Server as HttpServer } from "http";
import { Server as SocketIOServer } from "socket.io";

export function createSocketServer(server: HttpServer, clientOrigins: string[]): SocketIOServer {
  const io = new SocketIOServer(server, {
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