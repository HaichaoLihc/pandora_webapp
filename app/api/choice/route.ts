import { Choice } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildNextPairPayload, canonicalizePair } from "@/lib/game";

type ChoiceRequestBody = {
  sessionId?: unknown;
  itemAId?: unknown;
  itemBId?: unknown;
  choice?: unknown;
  responseTimeMs?: unknown;
  reasonTag?: unknown;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export async function POST(request: Request) {
  try {
    const body: ChoiceRequestBody = await request.json();
    const sessionId = isNonEmptyString(body.sessionId) ? body.sessionId.trim() : "";
    const itemAId = isNonEmptyString(body.itemAId) ? body.itemAId.trim() : "";
    const itemBId = isNonEmptyString(body.itemBId) ? body.itemBId.trim() : "";
    const choice = body.choice;
    const responseTimeMs =
      typeof body.responseTimeMs === "number" && Number.isFinite(body.responseTimeMs)
        ? Math.max(0, Math.round(body.responseTimeMs))
        : NaN;
    const reasonTag =
      typeof body.reasonTag === "string" && body.reasonTag.trim().length > 0
        ? body.reasonTag.trim().slice(0, 80)
        : null;

    if (!sessionId || !itemAId || !itemBId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    if (itemAId === itemBId) {
      return NextResponse.json({ error: "itemAId and itemBId must be different" }, { status: 400 });
    }
    if (choice !== Choice.A && choice !== Choice.B && choice !== Choice.SKIP) {
      return NextResponse.json({ error: "Invalid choice value" }, { status: 400 });
    }
    if (!Number.isFinite(responseTimeMs)) {
      return NextResponse.json({ error: "Invalid responseTimeMs" }, { status: 400 });
    }

    const items = await prisma.item.findMany({
      where: { id: { in: [itemAId, itemBId] } },
      select: { id: true },
    });
    if (items.length !== 2) {
      return NextResponse.json({ error: "One or more item ids do not exist" }, { status: 400 });
    }

    const winnerId = choice === Choice.A ? itemAId : choice === Choice.B ? itemBId : null;
    const loserId = choice === Choice.A ? itemBId : choice === Choice.B ? itemAId : null;
    const [seenAId, seenBId] = canonicalizePair(itemAId, itemBId);

    await prisma.$transaction([
      prisma.choiceEvent.create({
        data: {
          sessionId,
          itemAId,
          itemBId,
          choice,
          winnerId,
          loserId,
          responseTimeMs,
          reasonTag,
        },
      }),
      prisma.sessionPair.upsert({
        where: {
          sessionId_itemAId_itemBId: {
            sessionId,
            itemAId: seenAId,
            itemBId: seenBId,
          },
        },
        update: {},
        create: {
          sessionId,
          itemAId: seenAId,
          itemBId: seenBId,
        },
      }),
    ]);

    const payload = await buildNextPairPayload(sessionId);
    return NextResponse.json(payload);
  } catch (error) {
    console.error("POST /api/choice failed", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
