"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Item = {
  id: string;
  slug: string;
  imagePath: string;
  tags: string | null;
  createdAt: string;
};

type NextPairPayload = {
  sessionId: string;
  a: Item | null;
  b: Item | null;
  picksToday: number;
  totalPicks: number;
};

const SESSION_KEY = "pairwise-session-id";

export default function HomePage() {
  const [data, setData] = useState<NextPairPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerStartRef = useRef<number>(0);
  const pendingVoteRef = useRef(false);
  const swipeStartXRef = useRef<number | null>(null);
  const swipeStartAtRef = useRef<number>(0);

  const picksToday = useMemo(() => data?.picksToday ?? 0, [data?.picksToday]);

  const beginRound = useCallback((payload: NextPairPayload) => {
    setData(payload);
    timerStartRef.current = performance.now();
  }, []);

  const fetchNextPair = useCallback(
    async (overrideSessionId?: string) => {
      const localSessionId =
        overrideSessionId ??
        localStorage.getItem(SESSION_KEY) ??
        (typeof crypto !== "undefined" ? crypto.randomUUID() : `${Date.now()}`);

      localStorage.setItem(SESSION_KEY, localSessionId);
      setLoading(true);
      setError(null);

      try {
        const response = await fetch(`/api/next-pair?sessionId=${encodeURIComponent(localSessionId)}`, {
          cache: "no-store",
        });
        const payload = (await response.json()) as NextPairPayload | { error: string };

        if (!response.ok) {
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
    [beginRound],
  );

  useEffect(() => {
    fetchNextPair().catch(() => null);
  }, [fetchNextPair]);

  const submitChoice = useCallback(
    async (choice: "A" | "B") => {
      if (!data?.a || !data.b || submitting || pendingVoteRef.current) {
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
            sessionId: data.sessionId,
            itemAId: data.a.id,
            itemBId: data.b.id,
            choice,
            responseTimeMs,
          }),
        });

        const payload = (await response.json()) as NextPairPayload | { error: string };
        if (!response.ok) {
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
    [beginRound, data, submitting],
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

  const noPairsLeft = Boolean(data && (!data.a || !data.b));

  return (
    <main className="page">
      <div className="container">
        <section className="hud">
          <h1 className="title">Pick the better jewelry</h1>
          <div className="stats">Picks today: {picksToday}</div>
          {error ? <div className="error">{error}</div> : null}
        </section>

        {loading && !data ? (
          <section className="empty">Loading first pair...</section>
        ) : noPairsLeft ? (
          <section className="empty">
            <strong>No pairs left in this round.</strong>
            <button
              className="btn primary"
              type="button"
              onClick={() => {
                const nextSessionId =
                  typeof crypto !== "undefined" ? crypto.randomUUID() : `${Date.now()}`;
                localStorage.setItem(SESSION_KEY, nextSessionId);
                fetchNextPair(nextSessionId).catch(() => null);
              }}
            >
              Start New Round
            </button>
          </section>
        ) : (
          <>
            <section className="duel-wrap">
              <div className={`vs-badge${submitting ? " busy" : ""}`}>VS</div>
              <div
                className="duel-grid"
                onMouseDown={(event) => handleSwipeStart(event.clientX)}
                onMouseUp={(event) => handleSwipeEnd(event.clientX)}
                onTouchStart={(event) => handleSwipeStart(event.changedTouches[0].clientX)}
                onTouchEnd={(event) => handleSwipeEnd(event.changedTouches[0].clientX)}
              >
                <button
                  className="duel-panel"
                  type="button"
                  onClick={() => submitChoice("A")}
                  disabled={submitting}
                >
                  <img className="image" src={data?.a?.imagePath} alt={data?.a?.slug ?? "Image A"} />
                  <div className="panel-top">LEFT</div>
                  <div className="panel-bottom">{data?.a?.tags ?? "No tags"}</div>
                </button>
                <button
                  className="duel-panel"
                  type="button"
                  onClick={() => submitChoice("B")}
                  disabled={submitting}
                >
                  <img className="image" src={data?.b?.imagePath} alt={data?.b?.slug ?? "Image B"} />
                  <div className="panel-top">RIGHT</div>
                  <div className="panel-bottom">{data?.b?.tags ?? "No tags"}</div>
                </button>
              </div>
            </section>

            <section className="hint-row">
              <div className="hint-text">Tap a side or swipe left/right</div>
              {submitting ? (
                <div className="hint-text subtle">Saving your vote...</div>
              ) : (
                <div className="hint-text subtle">Desktop: use left/right arrow keys</div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
