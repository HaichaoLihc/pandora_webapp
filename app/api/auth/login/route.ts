import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  createUserSession,
  isSameOriginRequest,
  normalizeUsername,
  revokeSessionFromRequest,
  setSessionCookie,
} from "@/lib/auth/session";

type LoginBody = {
  username?: unknown;
};

export async function POST(request: NextRequest) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    let body: LoginBody;
    try {
      body = (await request.json()) as LoginBody;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const username = normalizeUsername(body.username);
    if (!username) {
      return NextResponse.json(
        { error: "Invalid username. Use 3-32 chars: lowercase letters, numbers, underscore." },
        { status: 400 },
      );
    }

    const user = await prisma.user.upsert({
      where: { username },
      update: {},
      create: { username },
      select: { id: true, username: true },
    });

    await revokeSessionFromRequest(request);

    const { token, expiresAt } = await createUserSession(user.id);
    const response = NextResponse.json({ user });
    setSessionCookie(response, token, expiresAt);
    return response;
  } catch (error) {
    console.error("POST /api/auth/login failed", error);

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2021" || error.code === "P2022") {
        return NextResponse.json(
          { error: "Auth tables are missing. Run `npx prisma migrate dev`, then restart the server." },
          { status: 500 },
        );
      }
    }

    if (error instanceof Prisma.PrismaClientInitializationError) {
      return NextResponse.json(
        { error: "Database is unavailable. Check DATABASE_URL/DIRECT_URL and database connectivity." },
        { status: 503 },
      );
    }

    if (error instanceof TypeError && error.message.includes("upsert")) {
      return NextResponse.json(
        { error: "Prisma client is stale. Run `npx prisma generate`, then restart the server." },
        { status: 500 },
      );
    }

    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
