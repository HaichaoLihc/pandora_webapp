import { Choice, Item } from "@prisma/client";
import { prisma } from "./db";
import { selectNextPair } from "./pairing";

export type NextPairPayload = {
  roundId: string;
  a: Item | null;
  b: Item | null;
  picksToday: number;
};

function localDayStart(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

async function getStats(userId: string) {
  const dayStart = localDayStart();
  const picksToday = await prisma.choiceEvent.count({
    where: {
      userId,
      createdAt: { gte: dayStart },
      choice: { not: Choice.SKIP },
    },
  });

  return { picksToday };
}

async function pickNextPair(): Promise<{ a: Item; b: Item } | null> {
  const items = await prisma.item.findMany({
    where: {
      imagePaths: {
        isEmpty: false,
      },
      category: {
        not: null,
      },
      NOT: {
        category: "",
      },
    },
  });
  return selectNextPair(items);
}

type BuildNextPairPayloadArgs = {
  userId: string;
  roundId: string;
};

export async function buildNextPairPayload({
  userId,
  roundId,
}: BuildNextPairPayloadArgs): Promise<NextPairPayload> {
  const [{ picksToday }, pair] = await Promise.all([getStats(userId), pickNextPair()]);

  return {
    roundId,
    a: pair?.a ?? null,
    b: pair?.b ?? null,
    picksToday,
  };
}
