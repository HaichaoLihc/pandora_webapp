import { NextRequest, NextResponse } from "next/server";
import { buildNextPairPayload } from "@/lib/game";

export async function GET(request: NextRequest) {
  try {
    const querySessionId = request.nextUrl.searchParams.get("sessionId");
    const sessionId = querySessionId?.trim() || crypto.randomUUID();

    if (sessionId.length > 128) {
      return NextResponse.json({ error: "sessionId too long" }, { status: 400 });
    }

    const payload = await buildNextPairPayload(sessionId);
    return NextResponse.json(payload);
  } catch (error) {
    console.error("GET /api/next-pair failed", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
