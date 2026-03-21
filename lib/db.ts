import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var prisma: PrismaClient | undefined;
}

function createPrismaClient() {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

function hasRequiredDelegates(client: PrismaClient): boolean {
  const candidate = client as PrismaClient & {
    user?: unknown;
    userSession?: unknown;
  };
  return Boolean(candidate.user && candidate.userSession);
}

const globalClient = globalThis.prisma;
const shouldReuseGlobalClient = globalClient ? hasRequiredDelegates(globalClient) : false;

export const prisma = shouldReuseGlobalClient ? globalClient! : createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.prisma = prisma;
}
