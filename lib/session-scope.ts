const ROUND_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export function parseRoundId(input: unknown): string | null {
  if (typeof input !== "string") {
    return null;
  }

  const value = input.trim();
  return ROUND_ID_PATTERN.test(value) ? value : null;
}

export function createScopedSessionId(userId: string, roundId: string): string {
  return `${userId}:${roundId}`;
}
