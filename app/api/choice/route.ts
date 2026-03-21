import { Choice, Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { getAuthUserFromRequest, isSameOriginRequest } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { buildNextPairPayload } from "@/lib/game";
import { createScopedSessionId, parseRoundId } from "@/lib/session-scope";

type ChoiceRequestBody = {
  roundId?: unknown;
  itemAId?: unknown;
  itemBId?: unknown;
  choice?: unknown;
  responseTimeMs?: unknown;
  reasonTag?: unknown;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export async function POST(request: NextRequest) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const user = await getAuthUserFromRequest(request);
    const userId = user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: ChoiceRequestBody;
    try {
      body = (await request.json()) as ChoiceRequestBody;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const roundId = parseRoundId(body.roundId);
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

    if (!itemAId || !itemBId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    if (!roundId) {
      return NextResponse.json({ error: "Invalid roundId" }, { status: 400 });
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
    const sessionId = createScopedSessionId(userId, roundId);

    await prisma.choiceEvent.create({
      data: {
        userId,
        sessionId,
        itemAId,
        itemBId,
        choice,
        winnerId,
        loserId,
        responseTimeMs,
        reasonTag,
      },
    });

    const payload = await buildNextPairPayload({
      userId,
      roundId,
    });
    return NextResponse.json(payload);
  } catch (error) {
    console.error("POST /api/choice failed", error);

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2003") {
        return NextResponse.json(
          {
            error:
              "Database foreign keys are out of sync with the app schema. Run `npx prisma migrate deploy` and restart the server.",
          },
          { status: 500 },
        );
      }
      if (error.code === "P2021" || error.code === "P2022") {
        return NextResponse.json(
          { error: "Database schema is missing expected tables/columns. Run `npx prisma migrate deploy`." },
          { status: 500 },
        );
      }
    }

    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
