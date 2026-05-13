"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrismaClient = getPrismaClient;
exports.disconnectPrisma = disconnectPrisma;
const client_1 = require("@prisma/client");
let prismaClient = null;
function getPrismaClient(databaseUrl) {
    if (!databaseUrl) {
        return null;
    }
    if (!prismaClient) {
        prismaClient = new client_1.PrismaClient({
            datasourceUrl: databaseUrl
        });
    }
    return prismaClient;
}
async function disconnectPrisma() {
    if (!prismaClient) {
        return;
    }
    await prismaClient.$disconnect();
    prismaClient = null;
}
