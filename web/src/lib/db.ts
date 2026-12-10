import { Prisma, PrismaClient } from "@prisma/client";

/**
 * Dev HMR keeps `globalThis.prisma` across reloads. After `prisma generate`
 * adds models/fields/relations, that singleton can serve a stale datamodel
 * (vaultStored, avatarKey, ticTacToeClub, …). Bust when the full DMMF surface
 * changes, or when the cached client is missing a model delegate.
 */
const FIELD_STAMP = Prisma.dmmf.datamodel.models
  .map((m) => `${m.name}:${m.fields.map((f) => f.name).sort().join(",")}`)
  .sort()
  .join("|");

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaFieldStamp?: string;
};

/** Fail fast on flaky remote Postgres instead of hanging the request. */
function databaseUrlWithTimeouts(raw = process.env.DATABASE_URL) {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (!url.searchParams.has("connect_timeout")) {
      url.searchParams.set("connect_timeout", "5");
    }
    if (!url.searchParams.has("pool_timeout")) {
      url.searchParams.set("pool_timeout", "10");
    }
    return url.toString();
  } catch {
    return raw;
  }
}

/** Prisma P1001/P1002/P1017 or host-unreachable messages from remote DB blips. */
export function isDbUnreachable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; message?: string };
  if (e.code === "P1001" || e.code === "P1002" || e.code === "P1017") return true;
  const msg = e.message ?? "";
  return (
    msg.includes("Can't reach database server") ||
    msg.includes("Connection refused") ||
    msg.includes("Timed out fetching a new connection")
  );
}

function modelDelegateKey(modelName: string) {
  return modelName.charAt(0).toLowerCase() + modelName.slice(1);
}

/** True when HMR kept an old PrismaClient that lacks newly generated models. */
function clientMissingDelegates(client: PrismaClient) {
  const bag = client as unknown as Record<string, unknown>;
  for (const name of Object.values(Prisma.ModelName)) {
    if (!bag[modelDelegateKey(name)]) return true;
  }
  return false;
}

function createPrisma() {
  const url = databaseUrlWithTimeouts();
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    ...(url ? { datasources: { db: { url } } } : {}),
  });
}

if (
  process.env.NODE_ENV !== "production" &&
  globalForPrisma.prisma &&
  (globalForPrisma.prismaFieldStamp !== FIELD_STAMP ||
    clientMissingDelegates(globalForPrisma.prisma))
) {
  void globalForPrisma.prisma.$disconnect().catch(() => undefined);
  globalForPrisma.prisma = undefined;
}

export const prisma = globalForPrisma.prisma ?? createPrisma();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaFieldStamp = FIELD_STAMP;
}
