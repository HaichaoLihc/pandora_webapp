import { createHash, randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

const SESSION_COOKIE_NAME = "app_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14;
const USERNAME_PATTERN = /^[a-z0-9_]{3,32}$/;

export type AuthUser = {
  id: string;
  username: string;
};

export function normalizeUsername(input: unknown): string | null {
  if (typeof input !== "string") {
    return null;
  }

  const value = input.trim().toLowerCase();
  return USERNAME_PATTERN.test(value) ? value : null;
}

export function isSameOriginRequest(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    return true;
  }

  return origin === request.nextUrl.origin;
}

function shouldUseSecureCookies(): boolean {
  return (
    process.env.SESSION_COOKIE_SECURE === "true" ||
    (process.env.NODE_ENV === "production" && process.env.SESSION_COOKIE_SECURE !== "false")
  );
}

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function setSessionCookie(response: NextResponse, token: string, expiresAt: Date) {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: shouldUseSecureCookies(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: shouldUseSecureCookies(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function createUserSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const now = Date.now();
  const expiresAt = new Date(now + SESSION_TTL_MS);
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);

  await prisma.userSession.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  // Keep session table tidy.
  await prisma.userSession.deleteMany({
    where: {
      expiresAt: {
        lt: new Date(now),
      },
    },
  });

  return { token, expiresAt };
}

export async function revokeSessionFromRequest(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return;
  }

  await prisma.userSession.deleteMany({
    where: {
      tokenHash: hashSessionToken(token),
    },
  });
}

export async function getAuthUserFromRequest(request: NextRequest): Promise<AuthUser | null> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }

  const session = await prisma.userSession.findUnique({
    where: {
      tokenHash: hashSessionToken(token),
    },
    include: {
      user: {
        select: {
          id: true,
          username: true,
        },
      },
    },
  });

  if (!session) {
    return null;
  }

  const now = Date.now();
  if (session.expiresAt.getTime() <= now) {
    await prisma.userSession.delete({
      where: {
        id: session.id,
      },
    });
    return null;
  }

  if (now - session.lastSeenAt.getTime() > 60_000) {
    await prisma.userSession.update({
      where: {
        id: session.id,
      },
      data: {
        lastSeenAt: new Date(now),
      },
    });
  }

  return session.user;
}
