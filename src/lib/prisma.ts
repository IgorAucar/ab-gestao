import { PrismaClient } from "@prisma/client";

// Uma única instância do Prisma por processo.
// Em desenvolvimento o Next recarrega módulos; guardar no globalThis evita abrir
// uma conexão nova a cada recarga.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
