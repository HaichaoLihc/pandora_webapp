import { Choice, Item } from "@prisma/client";
import { prisma } from "./db";

export type NextPairPayload = {
  sessionId: string;
  a: Item | null;
  b: Item | null;
  picksToday: number;
  totalPicks: number;
};

export function canonicalizePair(itemAId: string, itemBId: string): [string, string] {
  return [itemAId, itemBId].sort((left, right) => left.localeCompare(right)) as [string, string];
}

function localDayStart(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

async function getStats() {
  const dayStart = localDayStart();
  const [picksToday, totalPicks] = await Promise.all([
    prisma.choiceEvent.count({
      where: {
        createdAt: { gte: dayStart },
        choice: { not: Choice.SKIP },
      },
    }),
    prisma.choiceEvent.count({
      where: {
        choice: { not: Choice.SKIP },
      },
    }),
  ]);

  return { picksToday, totalPicks };
}

async function pickNextPair(sessionId: string): Promise<{ a: Item; b: Item } | null> {
  const [items, history] = await Promise.all([
    prisma.item.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.sessionPair.findMany({
      where: { sessionId },
      select: { itemAId: true, itemBId: true },
    }),
  ]);

  if (items.length < 2) {
    return null;
  }

  const seen = new Set(history.map((pair) => `${pair.itemAId}::${pair.itemBId}`));
  const candidates: Array<[Item, Item]> = [];

  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const first = items[i];
      const second = items[j];
      const [left, right] = canonicalizePair(first.id, second.id);
      if (!seen.has(`${left}::${right}`)) {
        candidates.push([first, second]);
      }
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  const [first, second] = candidates[Math.floor(Math.random() * candidates.length)];
  return Math.random() < 0.5 ? { a: first, b: second } : { a: second, b: first };
}

export async function buildNextPairPayload(sessionId: string): Promise<NextPairPayload> {
  const [{ picksToday, totalPicks }, pair] = await Promise.all([getStats(), pickNextPair(sessionId)]);

  return {
    sessionId,
    a: pair?.a ?? null,
    b: pair?.b ?? null,
    picksToday,
    totalPicks,
  };
}
