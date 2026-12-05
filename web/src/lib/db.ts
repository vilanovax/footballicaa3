import { Prisma, PrismaClient } from "@prisma/client";

/**
 * Dev HMR keeps `globalThis.prisma` across reloads. After `prisma generate`
 * adds/removes User fields, that singleton can serve a stale datamodel and
 * blow up selects (vaultStored, avatarKey, …). Bust it when the generated
 * User scalar enum changes.
 */
const FIELD_STAMP = Object.keys(Prisma.UserScalarFieldEnum).sort().join(",");

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaFieldStamp?: string;
};

function createPrisma() {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

if (
  process.env.NODE_ENV !== "production" &&
  globalForPrisma.prisma &&
  globalForPrisma.prismaFieldStamp !== FIELD_STAMP
) {
  void globalForPrisma.prisma.$disconnect().catch(() => undefined);
  globalForPrisma.prisma = undefined;
}

export const prisma = globalForPrisma.prisma ?? createPrisma();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaFieldStamp = FIELD_STAMP;
}
