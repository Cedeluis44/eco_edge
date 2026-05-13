import { PrismaClient } from "@prisma/client";

let prismaClient: PrismaClient | null = null;

export function getPrismaClient(databaseUrl?: string): PrismaClient | null {
  if (!databaseUrl) {
    return null;
  }

  if (!prismaClient) {
    prismaClient = new PrismaClient({
      datasourceUrl: databaseUrl
    });
  }

  return prismaClient;
}

export async function disconnectPrisma(): Promise<void> {
  if (!prismaClient) {
    return;
  }

  await prismaClient.$disconnect();
  prismaClient = null;
}