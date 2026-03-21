"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { resolveItemMainImage } from "@/lib/item-display";

type Item = {
  id: string;
  category: string | null;
  url: string | null;
  name: string | null;
  price: string | null;
  description: string | null;
  dimensions: string | null;
  materials: string | null;
  imagePaths: string[];
};

type AuthUser = {
  id: string;
  username: string;
};

type NextPairPayload = {
  roundId: string;
  a: Item | null;
  b: Item | null;
  picksToday: number;
};

type AuthSessionPayload = {
  authenticated: boolean;
  user?: AuthUser;
};

const ROUND_KEY = "pairwise-round-id";
const AUTH_CHECK_TIMEOUT_MS = 5000;

function getItemTitle(item: Item): string {
  return item.name?.trim() || item.id;
}

function normalizeListString(value: string | null): string {
  if (!value) {
    return "N/A";
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return "N/A";
  }

  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    const cleaned = trimmed
      .slice(1, -1)
      .split(",")
      .map((part) => part.trim().replace(/^['\"]|['\"]$/g, ""))
      .filter(Boolean)
      .join(", ");

    return cleaned || "N/A";
  }

  return trimmed;
}

export default function HomePage() {
  const [authStatus, setAuthStatus] = useState<"loading" | "authenticated" | "unauthenticated">("loading");
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [usernameInput, setUsernameInput] = useState("");
  const [authPending, setAuthPending] = useState(false);

  const [data, setData] = useState<NextPairPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerStartRef = useRef<number>(0);
  const pendingVoteRef = useRef(false);
  const swipeStartXRef = useRef<number | null>(null);
  const swipeStartAtRef = useRef<number>(0);

  const picksToday = data?.picksToday ?? 0;

  const beginRound = useCallback((payload: NextPairPayload) => {
    setData(payload);
    timerStartRef.current = performance.now();
    localStorage.setItem(ROUND_KEY, payload.roundId);
  }, []);

  const loadAuthSession = useCallback(async () => {
    setAuthStatus("loading");

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), AUTH_CHECK_TIMEOUT_MS);

      const response = await fetch("/api/auth/session", {
        cache: "no-store",
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));
      const payload = (await response.json()) as AuthSessionPayload;

      if (!response.ok || !payload.authenticated || !payload.user) {
        setAuthUser(null);
        setAuthStatus("unauthenticated");
        return;
      }

      setAuthUser(payload.user);
      setAuthStatus("authenticated");
    } catch {
      setAuthUser(null);
      setAuthStatus("unauthenticated");
    }
  }, []);

  const fetchNextPair = useCallback(
    async (overrideRoundId?: string) => {
      if (authStatus !== "authenticated" || !authUser) {
        return;
      }

      const localRoundId =
        overrideRoundId ??
        localStorage.getItem(ROUND_KEY) ??
        (typeof crypto !== "undefined" ? crypto.randomUUID() : `${Date.now()}`);

      localStorage.setItem(ROUND_KEY, localRoundId);
      setLoading(true);
      setError(null);

      try {
        const response = await fetch(`/api/next-pair?roundId=${encodeURIComponent(localRoundId)}`, {
          cache: "no-store",
        });
        const payload = (await response.json()) as NextPairPayload | { error: string };

        if (!response.ok) {
          if (response.status === 401) {
            setAuthUser(null);
            setAuthStatus("unauthenticated");
            setData(null);
            localStorage.removeItem(ROUND_KEY);
            return;
          }

          const message = "error" in payload ? payload.error : "Unable to load next pair";
          throw new Error(message);
        }

        beginRound(payload as NextPairPayload);
      } catch (fetchError) {
        setError(fetchError instanceof Error ? fetchError.message : "Failed to load pair");
      } finally {
        setLoading(false);
      }
    },
    [authStatus, authUser, beginRound],
  );

  useEffect(() => {
    loadAuthSession().catch(() => null);
  }, [loadAuthSession]);

  useEffect(() => {
    if (authStatus === "authenticated") {
      fetchNextPair().catch(() => null);
      return;
    }

    setData(null);
    setSubmitting(false);
    setError(null);
    setLoading(authStatus === "loading");
  }, [authStatus, fetchNextPair]);

  const submitChoice = useCallback(
    async (choice: "A" | "B") => {
      if (authStatus !== "authenticated" || !authUser || !data?.a || !data.b || submitting || pendingVoteRef.current) {
        return;
      }

      pendingVoteRef.current = true;
      setSubmitting(true);
      setError(null);

      try {
        const responseTimeMs = Math.max(0, Math.round(performance.now() - timerStartRef.current));
        const response = await fetch("/api/choice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roundId: data.roundId,
            itemAId: data.a.id,
            itemBId: data.b.id,
            choice,
            responseTimeMs,
          }),
        });

        const payload = (await response.json()) as NextPairPayload | { error: string };
        if (!response.ok) {
          if (response.status === 401) {
            setAuthUser(null);
            setAuthStatus("unauthenticated");
            setData(null);
            localStorage.removeItem(ROUND_KEY);
            return;
          }

          const message = "error" in payload ? payload.error : "Failed to submit choice";
          throw new Error(message);
        }

        beginRound(payload as NextPairPayload);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : "Failed to submit choice");
      } finally {
        pendingVoteRef.current = false;
        setSubmitting(false);
      }
    },
    [authStatus, authUser, beginRound, data, submitting],
  );

  const handleSwipeStart = useCallback((clientX: number) => {
    swipeStartXRef.current = clientX;
    swipeStartAtRef.current = performance.now();
  }, []);

  const handleSwipeEnd = useCallback(
    (clientX: number) => {
      if (swipeStartXRef.current === null || submitting) {
        return;
      }

      const distanceX = clientX - swipeStartXRef.current;
      const elapsedMs = performance.now() - swipeStartAtRef.current;
      swipeStartXRef.current = null;

      if (Math.abs(distanceX) < 56 || elapsedMs > 700) {
        return;
      }

      void submitChoice(distanceX > 0 ? "B" : "A");
    },
    [submitChoice, submitting],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        void submitChoice("A");
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        void submitChoice("B");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [submitChoice]);

  const handleLogin = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setAuthPending(true);
      setError(null);

      try {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: usernameInput }),
        });

        const payload = (await response.json()) as { user?: AuthUser; error?: string };
        if (!response.ok || !payload.user) {
          throw new Error(payload.error ?? "Unable to sign in");
        }

        setAuthUser(payload.user);
        setAuthStatus("authenticated");
        localStorage.removeItem(ROUND_KEY);
      } catch (loginError) {
        setError(loginError instanceof Error ? loginError.message : "Unable to sign in");
      } finally {
        setAuthPending(false);
      }
    },
    [usernameInput],
  );

  const handleLogout = useCallback(async () => {
    setAuthPending(true);

    try {
      await fetch("/api/auth/logout", {
        method: "POST",
      });
    } finally {
      setAuthUser(null);
      setAuthStatus("unauthenticated");
      setData(null);
      localStorage.removeItem(ROUND_KEY);
      setAuthPending(false);
    }
  }, []);

  if (authStatus === "loading") {
    return (
      <main className="page">
        <div className="container">
          <section className="empty loading-shell">
            <div className="selection-loader" aria-hidden="true">
              <span className="loader-ring" />
            </div>
            <div className="loading-label">Checking login</div>
          </section>
        </div>
      </main>
    );
  }

  if (authStatus !== "authenticated" || !authUser) {
    return (
      <main className="page auth-page">
        <div className="container auth-container">
          <section className="auth-stage">
            <div className="brand-wordmark">PANDORA</div>
            <h1 className="auth-title">Sign in</h1>
            <p className="auth-description">Enter your username to continue.</p>
            <form onSubmit={handleLogin} className="auth-form">
              <label className="auth-label" htmlFor="username-input">
                Username
              </label>
              <input
                id="username-input"
                type="text"
                value={usernameInput}
                onChange={(event) => setUsernameInput(event.target.value)}
                placeholder="studio_01"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                minLength={3}
                maxLength={32}
                pattern="[a-z0-9_]{3,32}"
                required
                className="auth-input"
              />
              <button className="btn primary auth-submit" type="submit" disabled={authPending}>
                {authPending ? "Signing in..." : "Continue"}
              </button>
            </form>
            <div className="auth-note">Lowercase letters, numbers, underscores.</div>
            {error ? (
              <div className="auth-error" aria-live="polite">
                {error}
              </div>
            ) : null}
          </section>
        </div>
      </main>
    );
  }

  const noPairsLeft = Boolean(data && (!data.a || !data.b));
  const hasRenderablePair = Boolean(data?.a && data.b);
  const renderableEntries: Array<{ side: "A" | "B"; item: Item }> =
    data?.a && data.b
      ? [
          { side: "A", item: data.a },
          { side: "B", item: data.b },
        ]
      : [];

  return (
    <main className="page">
      <div className="container">
        <section className="hud">
          <div>
            <div className="brand-wordmark">PANDORA</div>
            <h1 className="title">Jewelry Pair Curation</h1>
            <div className="stats">Picks today: {picksToday}</div>
            <div className="hint-text subtle">Signed in as {authUser.username}</div>
          </div>
          <div>
            <button className="btn" type="button" onClick={() => handleLogout().catch(() => null)} disabled={authPending}>
              {authPending ? "Signing out..." : "Sign out"}
            </button>
          </div>
          {error ? <div className="error">{error}</div> : null}
        </section>

        {loading && !data ? (
          <section className="empty loading-shell">
            <div className="selection-loader" aria-hidden="true">
              <span className="loader-ring" />
            </div>
            <div className="loading-label">Loading first pair</div>
          </section>
        ) : !data ? (
          <section className="empty">
            <strong>Could not load a pair.</strong>
            <button className="btn primary" type="button" onClick={() => fetchNextPair().catch(() => null)}>
              Try Again
            </button>
          </section>
        ) : hasRenderablePair ? (
          <>
            <section className="duel-wrap">
              <div className={`selection-loading${submitting ? " active" : ""}`} aria-live="polite" aria-busy={submitting}>
                <div className="selection-loader">
                  <span className="loader-ring" />
                  <div className="loader-text">Saving your choice</div>
                  <div className="loader-subtext">Preparing the next pair</div>
                </div>
              </div>
              <div
                className="duel-grid"
                onMouseDown={(event) => handleSwipeStart(event.clientX)}
                onMouseUp={(event) => handleSwipeEnd(event.clientX)}
                onTouchStart={(event) => handleSwipeStart(event.changedTouches[0].clientX)}
                onTouchEnd={(event) => handleSwipeEnd(event.changedTouches[0].clientX)}
              >
                {renderableEntries.map((entry) => (
                  <article className="duel-panel" key={entry.side}>
                    <button
                      className="duel-image-button"
                      type="button"
                      onClick={() => submitChoice(entry.side)}
                      disabled={submitting}
                    >
                      <img
                        className="image"
                        src={resolveItemMainImage(entry.item)}
                        alt={getItemTitle(entry.item)}
                        loading="lazy"
                      />
                    </button>
                    <div className="panel-meta">
                      <div className="item-name">{getItemTitle(entry.item)}</div>
                      <div className="panel-bottom">
                        {[entry.item.category, entry.item.price].filter(Boolean).join(" · ") || "No metadata"}
                      </div>
                      <details className="item-details" onClick={(event) => event.stopPropagation()}>
                        <summary>Item details</summary>
                        <div className="item-detail-row">
                          <span>Description</span>
                          <p>{entry.item.description?.trim() || "N/A"}</p>
                        </div>
                        <div className="item-detail-row">
                          <span>Dimensions</span>
                          <p>{entry.item.dimensions?.trim() || "N/A"}</p>
                        </div>
                        <div className="item-detail-row">
                          <span>Materials</span>
                          <p>{normalizeListString(entry.item.materials)}</p>
                        </div>
                      </details>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section className="hint-row">
              <div className="hint-text">Tap or swipe to choose your preferred piece</div>
              {submitting ? (
                <div className="hint-text subtle">Saving your vote...</div>
              ) : (
                <div className="hint-text subtle">Desktop: use arrow keys</div>
              )}
            </section>
          </>
        ) : noPairsLeft ? (
          <section className="empty">
            <strong>No items available yet.</strong>
          </section>
        ) : (
          <section className="empty">
            <strong>Pair data is incomplete.</strong>
            <button className="btn primary" type="button" onClick={() => fetchNextPair(data.roundId).catch(() => null)}>
              Load Another Pair
            </button>
          </section>
        )}
      </div>
    </main>
  );
}
