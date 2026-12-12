import { Prisma, PrismaClient } from "@prisma/client";

/**
 * Dev HMR keeps `globalThis.prisma` across reloads. After `prisma generate`
 * adds models/fields/relations, that singleton can serve a stale datamodel
 * (vaultStored, avatarKey, ticTacToeClub, footballer, …). Bust when the full
 * DMMF surface changes, or when the cached client is missing a model delegate.
 *
 * `Prisma.dmmf` is Node-only — Turbopack client evaluation (e.g. a mistaken
 * client import of this module) has no DMMF. Fall back to ModelName.
 *
 * Access goes through a Proxy so every request re-checks delegates — module
 * init alone is not enough when Turbopack keeps an old PrismaClient on
 * globalThis after generate.
 */
function buildFieldStamp(): string {
  const dmmf = (
    Prisma as unknown as {
      dmmf?: {
        datamodel?: {
          models?: Array<{ name: string; fields: Array<{ name: string }> }>;
        };
      };
    }
  ).dmmf;
  const models = dmmf?.datamodel?.models;
  if (models?.length) {
    return models
      .map((m) => `${m.name}:${m.fields.map((f) => f.name).sort().join(",")}`)
      .sort()
      .join("|");
  }
  return `models:${Object.values(Prisma.ModelName).sort().join(",")}`;
}

const FIELD_STAMP = buildFieldStamp();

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
    const key = modelDelegateKey(name);
    const delegate = bag[key];
    if (!delegate || typeof (delegate as { findMany?: unknown }).findMany !== "function") {
      return true;
    }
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

function disposeStale(client: PrismaClient | undefined) {
  if (!client) return;
  void client.$disconnect().catch(() => undefined);
}

function resolvePrisma(): PrismaClient {
  const cached = globalForPrisma.prisma;
  const stale =
    process.env.NODE_ENV !== "production" &&
    cached &&
    (globalForPrisma.prismaFieldStamp !== FIELD_STAMP || clientMissingDelegates(cached));

  if (stale) {
    disposeStale(cached);
    globalForPrisma.prisma = undefined;
  }

  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrisma();
  }

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prismaFieldStamp = FIELD_STAMP;
  }

  return globalForPrisma.prisma;
}

/**
 * Live Prisma client. In dev, property access re-validates the HMR singleton
 * so a post-`prisma generate` client without new delegates gets replaced.
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, _receiver) {
    const client = resolvePrisma();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(client) : value;
  },
});
