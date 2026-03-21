import { NextRequest, NextResponse } from "next/server";
import { getAuthUserFromRequest } from "@/lib/auth/session";
import { buildNextPairPayload } from "@/lib/game";
import { parseRoundId } from "@/lib/session-scope";

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthUserFromRequest(request);
    const userId = user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const queryRoundId = request.nextUrl.searchParams.get("roundId");
    const roundId = queryRoundId?.trim() ? parseRoundId(queryRoundId) : crypto.randomUUID();
    if (!roundId) {
      return NextResponse.json({ error: "Invalid roundId" }, { status: 400 });
    }

    const payload = await buildNextPairPayload({
      userId,
      roundId,
    });

    return NextResponse.json(payload);
  } catch (error) {
    console.error("GET /api/next-pair failed", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
