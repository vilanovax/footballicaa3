import { Prisma, PrismaClient } from "@prisma/client";

/**
 * Dev HMR keeps `globalThis.prisma` across reloads. After `prisma generate`
 * adds models/fields, that singleton can serve a stale datamodel and blow up
 * selects (vaultStored, avatarKey, tactic, …). Bust when the generated
 * model/field surface changes.
 */
const FIELD_STAMP = [
  ...Object.values(Prisma.ModelName).sort(),
  ...Object.keys(Prisma.UserScalarFieldEnum).sort(),
  ...Object.keys(Prisma.MatchScalarFieldEnum).sort(),
].join("|");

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
