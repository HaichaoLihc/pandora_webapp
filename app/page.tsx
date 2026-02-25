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
const REASON_TAGS = ["too busy", "nice balance", "love colors", "concept fit"];

export default function HomePage() {
  const [data, setData] = useState<NextPairPayload | null>(null);
  const [reasonTag, setReasonTag] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerStartRef = useRef<number>(0);

  const sessionId = useMemo(() => data?.sessionId ?? null, [data?.sessionId]);

  const beginRound = useCallback((payload: NextPairPayload) => {
    setData(payload);
    setReasonTag(null);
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
    async (choice: "A" | "B" | "SKIP") => {
      if (!data?.a || !data.b || submitting) {
        return;
      }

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
            reasonTag: reasonTag ?? undefined,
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
        setSubmitting(false);
      }
    },
    [beginRound, data, reasonTag, submitting],
  );

  const noPairsLeft = Boolean(data && (!data.a || !data.b));

  return (
    <main className="page">
      <div className="container">
        <section className="header">
          <div className="header-row">
            <strong>Pairwise Ranker</strong>
            <button
              className="btn"
              type="button"
              onClick={() => {
                const nextSessionId = crypto.randomUUID();
                localStorage.setItem(SESSION_KEY, nextSessionId);
                fetchNextPair(nextSessionId).catch(() => null);
              }}
              disabled={loading || submitting}
            >
              New Session
            </button>
          </div>
          <div className="session">Session: {sessionId ?? "loading..."}</div>
          <div className="stats">
            <span className="stat-pill">Picks today: {data?.picksToday ?? 0}</span>
            <span className="stat-pill">Total picks: {data?.totalPicks ?? 0}</span>
          </div>
          {error ? <div className="error">{error}</div> : null}
        </section>

        {loading && !data ? (
          <section className="empty">Loading first pair...</section>
        ) : noPairsLeft ? (
          <section className="empty">
            <strong>No unused pairs left in this session.</strong>
            <button className="btn primary" type="button" onClick={() => fetchNextPair().catch(() => null)}>
              Try Again
            </button>
          </section>
        ) : (
          <>
            <section className="pair-grid">
              <article className="card">
                <img className="image" src={data?.a?.imagePath} alt={data?.a?.slug ?? "Image A"} />
                <div className="card-content">
                  <div className="card-title">A: {data?.a?.slug}</div>
                  <div className="card-meta">{data?.a?.tags ?? "No tags"}</div>
                </div>
              </article>
              <article className="card">
                <img className="image" src={data?.b?.imagePath} alt={data?.b?.slug ?? "Image B"} />
                <div className="card-content">
                  <div className="card-title">B: {data?.b?.slug}</div>
                  <div className="card-meta">{data?.b?.tags ?? "No tags"}</div>
                </div>
              </article>
            </section>

            <section className="reason-row">
              {REASON_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={`tag-btn${reasonTag === tag ? " active" : ""}`}
                  onClick={() => setReasonTag((current) => (current === tag ? null : tag))}
                  disabled={submitting}
                >
                  {tag}
                </button>
              ))}
            </section>

            <section className="action-row">
              <button
                className="btn primary"
                type="button"
                onClick={() => submitChoice("A")}
                disabled={submitting}
              >
                Pick A
              </button>
              <button
                className="btn primary"
                type="button"
                onClick={() => submitChoice("B")}
                disabled={submitting}
              >
                Pick B
              </button>
              <button className="btn" type="button" onClick={() => submitChoice("SKIP")} disabled={submitting}>
                Skip
              </button>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
