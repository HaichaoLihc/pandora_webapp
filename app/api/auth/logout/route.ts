import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, isSameOriginRequest, revokeSessionFromRequest } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await revokeSessionFromRequest(request);

    const response = NextResponse.json({ ok: true });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    console.error("POST /api/auth/logout failed", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
