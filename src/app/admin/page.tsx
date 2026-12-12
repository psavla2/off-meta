"use client";

import { Fragment, useState, useCallback, useEffect } from "react";

const TIER_OPTIONS = [
  { fame: 1, label: "Iron (+5 LP)" },
  { fame: 2, label: "Silver (+15 LP)" },
  { fame: 3, label: "Gold (+30 LP)" },
  { fame: 4, label: "Diamond (+50 LP)" },
  { fame: 5, label: "Master (+75 LP)" },
] as const;

const FAME_LABEL: Record<number, string> = {
  1: "Iron",
  2: "Silver",
  3: "Gold",
  4: "Diamond",
  5: "Master",
};

function toTitleCase(input: string): string {
  const minor = new Set(["of", "the", "in", "and", "or", "to", "for", "on", "at"]);
  return input
    .trim()
    .split(/\s+/)
    .map((word, idx) => {
      if (!word) return "";
      // Preserve mixed case if user typed e.g. "xPeke" or "Bel'Veth"
      if (word !== word.toLowerCase() && word !== word.toUpperCase()) return word;
      const lower = word.toLowerCase();
      if (idx > 0 && minor.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

interface DistributionAnswer {
  canonical: string;
  count: number;
  pct: number;
}

interface RejectedGuess {
  raw: string;
  normalized: string;
  count: number;
}

interface AnswerReport {
  promptId: string;
  guess: string;
  count: number;
  lastReported: string;
}

interface LiveAddedAnswer {
  id: number;
  packId: string;
  promptId: string;
  canonical: string;
  fame: number;
  aliases: string[];
  createdAt: string;
}

interface AcceptDraft {
  promptId: string;
  guess: string;
  canonical: string;
  fame: number;
  aliasesText: string;
}

interface QuestionSuggestion {
  id: number;
  promptText: string;
  exampleAnswers: string | null;
  createdAt: string;
}

interface DailyPlayRow {
  date: string;
  uniquePlayers: number;
  dailyStarted: number;
  dailyCompleted: number;
  unlimitedStarted: number;
  unlimitedCompleted: number;
  avgDailyLp: number | null;
}

interface AdminPlayStats {
  todayUtc: string;
  totalUniquePlayers: number;
  totalRuns: number;
  totalCompletedRuns: number;
  daily: DailyPlayRow[];
}

export default function AdminPage() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [packId] = useState("league");
  const [promptId, setPromptId] = useState("");
  const [distributions, setDistributions] = useState<DistributionAnswer[]>([]);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [rejectedGuesses, setRejectedGuesses] = useState<RejectedGuess[]>([]);
  const [answerReports, setAnswerReports] = useState<AnswerReport[]>([]);
  const [resolvedReportCount, setResolvedReportCount] = useState(0);
  const [liveAddedAnswers, setLiveAddedAnswers] = useState<LiveAddedAnswer[]>([]);
  const [acceptDraft, setAcceptDraft] = useState<AcceptDraft | null>(null);
  const [savingAccept, setSavingAccept] = useState(false);
  const [suggestions, setSuggestions] = useState<QuestionSuggestion[]>([]);
  const [playStats, setPlayStats] = useState<AdminPlayStats | null>(null);
  const [reportsLoaded, setReportsLoaded] = useState(false);
  const [suggestionsLoaded, setSuggestionsLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const authHeader = `Basic ${btoa(`admin:${password}`)}`;

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthed(true);
  };

  const fetchDistributions = useCallback(async () => {
    if (!promptId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/distributions?packId=${packId}&promptId=${promptId}`,
        { headers: { Authorization: authHeader } }
      );
      if (res.status === 401 || res.status === 403) {
        setAuthed(false);
        return;
      }
      const data = await res.json();
      setDistributions(data.answers || []);
      setTotalPlayers(data.totalPlayers || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [promptId, packId, authHeader]);

  const fetchRejected = useCallback(async () => {
    if (!promptId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/rejected-guesses?packId=${packId}&promptId=${promptId}`,
        { headers: { Authorization: authHeader } }
      );
      const data = await res.json();
      setRejectedGuesses(data.guesses || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [promptId, packId, authHeader]);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/reports?packId=${packId}`, {
        headers: { Authorization: authHeader },
      });
      if (res.status === 401 || res.status === 403) {
        setAuthed(false);
        return;
      }
      const data = await res.json();
      setAnswerReports(data.reports || []);
      setResolvedReportCount(data.resolvedCount || 0);
      setReportsLoaded(true);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [authHeader, packId]);

  const addAlias = useCallback(
    async (canonical: string, alias: string, overridePromptId?: string) => {
      const pid = overridePromptId ?? promptId;
      try {
        const res = await fetch("/api/admin/alias", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: authHeader,
          },
          body: JSON.stringify({ packId, promptId: pid, canonical, alias }),
        });
        if (res.ok) {
          setMessage(`Added alias "${alias}" for "${canonical}" on ${pid}`);
          fetchRejected();
          fetchReports();
        }
      } catch (err) {
        console.error(err);
      }
    },
    [packId, promptId, authHeader, fetchRejected, fetchReports]
  );

  const dismissReport = useCallback(
    async (reportPromptId: string, guess: string) => {
      try {
        const res = await fetch("/api/admin/reports", {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Authorization: authHeader,
          },
          body: JSON.stringify({ promptId: reportPromptId, guess }),
        });
        if (res.ok) {
          setAnswerReports((prev) =>
            prev.filter(
              (r) => !(r.promptId === reportPromptId && r.guess === guess)
            )
          );
          setMessage(`Dismissed "${guess}" on ${reportPromptId}`);
        }
      } catch (err) {
        console.error(err);
      }
    },
    [authHeader]
  );

  const purgeResolvedReports = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/reports", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
        },
        body: JSON.stringify({ purgeResolved: true, packId }),
      });
      if (res.ok) {
        const data = await res.json();
        setResolvedReportCount(0);
        setMessage(`Cleared ${data.purgedGroups ?? 0} already-accepted report(s) from DB`);
        fetchReports();
      }
    } catch (err) {
      console.error(err);
    }
  }, [authHeader, packId, fetchReports]);

  const fetchSuggestions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/suggestions", {
        headers: { Authorization: authHeader },
      });
      if (res.status === 401 || res.status === 403) {
        setAuthed(false);
        return;
      }
      const data = await res.json();
      setSuggestions(data.suggestions || []);
      setSuggestionsLoaded(true);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [authHeader]);

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/stats?days=14", {
        headers: { Authorization: authHeader },
      });
      if (res.status === 401 || res.status === 403) {
        setAuthed(false);
        return;
      }
      const data = await res.json();
      setPlayStats(data);
    } catch (err) {
      console.error(err);
    }
  }, [authHeader]);

  const fetchAddedAnswers = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/answers?packId=${packId}`, {
        headers: { Authorization: authHeader },
      });
      if (res.status === 401 || res.status === 403) {
        setAuthed(false);
        return;
      }
      const data = await res.json();
      setLiveAddedAnswers(data.answers || []);
    } catch (err) {
      console.error(err);
    }
  }, [authHeader, packId]);

  const submitAcceptAnswer = useCallback(async () => {
    if (!acceptDraft || !acceptDraft.canonical.trim()) return;
    setSavingAccept(true);
    try {
      const parsedAliases = acceptDraft.aliasesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (
        acceptDraft.guess.trim().toLowerCase() !==
        acceptDraft.canonical.trim().toLowerCase()
      ) {
        parsedAliases.push(acceptDraft.guess.trim());
      }

      const res = await fetch("/api/admin/answers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
        },
        body: JSON.stringify({
          packId,
          promptId: acceptDraft.promptId,
          canonical: acceptDraft.canonical.trim(),
          fame: acceptDraft.fame,
          aliases: parsedAliases,
        }),
      });
      if (res.ok) {
        setMessage(
          `Accepted "${acceptDraft.canonical.trim()}" (${FAME_LABEL[acceptDraft.fame] ?? "Master"}) on ${acceptDraft.promptId} — live now!`
        );
        setAcceptDraft(null);
        fetchReports();
        fetchAddedAnswers();
      } else {
        const err = await res.json().catch(() => ({}));
        setMessage(`Error: ${err.error || "Failed to accept answer"}`);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingAccept(false);
    }
  }, [acceptDraft, authHeader, packId, fetchReports, fetchAddedAnswers]);

  const deleteLiveAnswer = useCallback(
    async (answer: LiveAddedAnswer) => {
      try {
        const res = await fetch("/api/admin/answers", {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Authorization: authHeader,
          },
          body: JSON.stringify({ id: answer.id }),
        });
        if (res.ok) {
          setLiveAddedAnswers((prev) => prev.filter((a) => a.id !== answer.id));
          setMessage(`Removed "${answer.canonical}" from ${answer.promptId}`);
          fetchReports();
        }
      } catch (err) {
        console.error(err);
      }
    },
    [authHeader, fetchReports]
  );

  // Auto-load player stats, reports, live added answers, and question ideas once logged in
  useEffect(() => {
    if (!authed) return;
    fetchStats();
    fetchReports();
    fetchAddedAnswers();
    fetchSuggestions();
  }, [authed, fetchStats, fetchReports, fetchAddedAnswers, fetchSuggestions]);

  if (!authed) {
    return (
      <main className="flex flex-1 items-center justify-center px-5">
        <form onSubmit={handleLogin} className="w-full max-w-xs space-y-4">
          <h1 className="font-title text-2xl font-bold text-accent text-center">Admin</h1>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="w-full rounded-lg border border-card-border bg-card px-4 py-3 text-foreground placeholder:text-dim focus:border-accent-secondary focus:outline-none"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-accent/15 py-2.5 text-sm font-semibold text-accent hover:bg-accent/25"
          >
            Login
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col px-5 py-8 max-w-3xl mx-auto w-full">
      <h1 className="font-title text-2xl font-bold text-accent mb-6">Admin Dashboard</h1>

      {message && (
        <div className="mb-4 rounded-lg bg-success/10 px-4 py-2 text-sm text-success">
          {message}
        </div>
      )}

      {/* Daily Players & Run Stats */}
      <section className="mb-8">
        <div className="flex items-center gap-3 mb-3">
          <h2 className="font-title text-lg font-bold text-foreground">
            Player Activity
          </h2>
          <button
            onClick={fetchStats}
            className="rounded-lg bg-accent/15 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent/25"
          >
            Refresh
          </button>
          {playStats && (
            <span className="text-xs text-dim ml-auto">
              UTC Today: {playStats.todayUtc}
            </span>
          )}
        </div>

        {playStats ? (
          <>
            {(() => {
              const todayRow = playStats.daily.find((d) => d.date === playStats.todayUtc);
              return (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                  <div className="rounded-lg border border-card-border bg-card/60 p-3.5">
                    <div className="text-[11px] uppercase tracking-wider text-muted">Today Players</div>
                    <div className="mt-1 font-title text-2xl font-bold text-accent tabular-nums">
                      {todayRow?.uniquePlayers ?? 0}
                    </div>
                  </div>
                  <div className="rounded-lg border border-card-border bg-card/60 p-3.5">
                    <div className="text-[11px] uppercase tracking-wider text-muted">Today Daily</div>
                    <div className="mt-1 font-title text-2xl font-bold text-foreground tabular-nums">
                      {todayRow?.dailyCompleted ?? 0}
                      <span className="text-xs font-normal text-dim ml-1">
                        / {todayRow?.dailyStarted ?? 0} started
                      </span>
                    </div>
                  </div>
                  <div className="rounded-lg border border-card-border bg-card/60 p-3.5">
                    <div className="text-[11px] uppercase tracking-wider text-muted">Today Unlimited</div>
                    <div className="mt-1 font-title text-2xl font-bold text-foreground tabular-nums">
                      {todayRow?.unlimitedStarted ?? 0}
                    </div>
                  </div>
                  <div className="rounded-lg border border-card-border bg-card/60 p-3.5">
                    <div className="text-[11px] uppercase tracking-wider text-muted">All-Time Players</div>
                    <div className="mt-1 font-title text-2xl font-bold text-accent-secondary tabular-nums">
                      {playStats.totalUniquePlayers}
                    </div>
                    <div className="text-[11px] text-dim tabular-nums">
                      {playStats.totalCompletedRuns} completed runs
                    </div>
                  </div>
                </div>
              );
            })()}

            {playStats.daily.length > 0 ? (
              <div className="rounded-lg border border-card-border overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-card-border bg-card/50">
                      <th className="px-4 py-2 text-left text-xs text-muted font-medium">Date (UTC)</th>
                      <th className="px-4 py-2 text-right text-xs text-muted font-medium">Unique Players</th>
                      <th className="px-4 py-2 text-right text-xs text-muted font-medium">Daily (Done / Start)</th>
                      <th className="px-4 py-2 text-right text-xs text-muted font-medium">Unlimited Runs</th>
                      <th className="px-4 py-2 text-right text-xs text-muted font-medium">Avg Daily LP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {playStats.daily.map((d) => (
                      <tr key={d.date} className="border-b border-card-border/50 last:border-0">
                        <td className="px-4 py-2 text-foreground tabular-nums">
                          {d.date}
                          {d.date === playStats.todayUtc && (
                            <span className="ml-2 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                              TODAY
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right font-semibold text-accent tabular-nums">
                          {d.uniquePlayers}
                        </td>
                        <td className="px-4 py-2 text-right text-foreground tabular-nums">
                          {d.dailyCompleted} / {d.dailyStarted}
                        </td>
                        <td className="px-4 py-2 text-right text-muted tabular-nums">
                          {d.unlimitedStarted}
                        </td>
                        <td className="px-4 py-2 text-right text-muted tabular-nums">
                          {d.avgDailyLp !== null ? `${d.avgDailyLp} LP` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-dim">No runs recorded yet.</p>
            )}
          </>
        ) : (
          <p className="text-xs text-dim">Loading player stats...</p>
        )}
      </section>

      {/* Prompt selector */}
      <div className="mb-6">
        <label className="block text-sm text-muted mb-1.5">Prompt ID</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={promptId}
            onChange={(e) => setPromptId(e.target.value)}
            placeholder="e.g. ionia-champions"
            className="flex-1 rounded-lg border border-card-border bg-card px-4 py-2.5 text-sm text-foreground placeholder:text-dim focus:border-accent-secondary focus:outline-none"
          />
          <button
            onClick={() => { fetchDistributions(); fetchRejected(); }}
            disabled={!promptId || loading}
            className="rounded-lg bg-accent-secondary/15 px-4 py-2.5 text-sm font-semibold text-accent-secondary hover:bg-accent-secondary/25 disabled:opacity-40"
          >
            {loading ? "Loading..." : "Load"}
          </button>
        </div>
      </div>

      {/* Distributions */}
      {distributions.length > 0 && (
        <section className="mb-8">
          <h2 className="font-title text-lg font-bold text-foreground mb-3">
            Pick Distribution
            <span className="text-sm font-normal text-muted ml-2">
              ({totalPlayers} players)
            </span>
          </h2>
          <div className="space-y-1.5">
            {distributions.map((a) => (
              <div key={a.canonical} className="flex items-center gap-3">
                <div className="w-32 text-sm text-foreground truncate">{a.canonical}</div>
                <div className="flex-1 h-5 bg-card-border/20 rounded overflow-hidden">
                  <div
                    className="h-full bg-accent-secondary/40 rounded"
                    style={{ width: `${Math.max(1, a.pct)}%` }}
                  />
                </div>
                <div className="w-16 text-right text-xs tabular-nums text-muted">
                  {a.count} ({a.pct}%)
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Rejected guesses */}
      {rejectedGuesses.length > 0 && (
        <section>
          <h2 className="font-title text-lg font-bold text-foreground mb-3">
            Rejected Guesses
          </h2>
          <div className="rounded-lg border border-card-border overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-card-border bg-card/50">
                  <th className="px-4 py-2 text-left text-xs text-muted font-medium">Input</th>
                  <th className="px-4 py-2 text-right text-xs text-muted font-medium">Count</th>
                  <th className="px-4 py-2 text-right text-xs text-muted font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {rejectedGuesses.map((g, i) => (
                  <tr key={i} className="border-b border-card-border/50 last:border-0">
                    <td className="px-4 py-2 text-foreground">{g.raw}</td>
                    <td className="px-4 py-2 text-right tabular-nums text-muted">{g.count}</td>
                    <td className="px-4 py-2 text-right">
                      <button
                        onClick={() => {
                          const canonical = window.prompt(`Add "${g.raw}" as alias for which answer?`);
                          if (canonical) addAlias(canonical, g.normalized);
                        }}
                        className="text-xs text-accent-secondary hover:underline"
                      >
                        Add alias
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Player reports ("This should count") */}
      <section className="mt-8">
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <h2 className="font-title text-lg font-bold text-foreground">
            Player Reports (&ldquo;This should count&rdquo;)
          </h2>
          <button
            onClick={fetchReports}
            disabled={loading}
            className="rounded-lg bg-accent/15 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent/25 disabled:opacity-40"
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
          {resolvedReportCount > 0 && (
            <div className="ml-auto flex items-center gap-2 text-xs text-dim">
              <span>{resolvedReportCount} already accepted (hidden)</span>
              <button
                onClick={purgeResolvedReports}
                className="rounded border border-card-border px-2 py-1 text-[11px] text-muted hover:text-foreground hover:border-foreground/30 transition-colors"
              >
                Purge from DB
              </button>
            </div>
          )}
        </div>
        {answerReports.length > 0 ? (
          <div className="rounded-lg border border-card-border overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-card-border bg-card/50">
                  <th className="px-4 py-2 text-left text-xs text-muted font-medium">Prompt</th>
                  <th className="px-4 py-2 text-left text-xs text-muted font-medium">Guess</th>
                  <th className="px-4 py-2 text-right text-xs text-muted font-medium">Count</th>
                  <th className="px-4 py-2 text-right text-xs text-muted font-medium">Last Reported</th>
                  <th className="px-4 py-2 text-right text-xs text-muted font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {answerReports.map((r, i) => {
                  const isAccepting =
                    acceptDraft?.promptId === r.promptId &&
                    acceptDraft?.guess === r.guess;
                  return (
                    <Fragment key={`${r.promptId}:${r.guess}:${i}`}>
                      <tr className="border-b border-card-border/50 last:border-0">
                        <td className="px-4 py-2 text-muted text-xs">{r.promptId}</td>
                        <td className="px-4 py-2 text-foreground">{r.guess}</td>
                        <td className="px-4 py-2 text-right tabular-nums font-semibold text-accent">{r.count}</td>
                        <td className="px-4 py-2 text-right text-xs text-dim tabular-nums">
                          {r.lastReported ? new Date(r.lastReported).toLocaleDateString() : "—"}
                        </td>
                        <td className="px-4 py-2 text-right space-x-3 whitespace-nowrap">
                          <button
                            onClick={() =>
                              setAcceptDraft(
                                isAccepting
                                  ? null
                                  : {
                                      promptId: r.promptId,
                                      guess: r.guess,
                                      canonical: toTitleCase(r.guess),
                                      fame: 5,
                                      aliasesText: "",
                                    }
                              )
                            }
                            className="rounded bg-success/15 px-2 py-0.5 text-xs font-semibold text-success hover:bg-success/25"
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => {
                              const canonical = window.prompt(`Add "${r.guess}" as alias for which answer?`);
                              if (canonical) addAlias(canonical, r.guess, r.promptId);
                            }}
                            className="text-xs text-accent-secondary hover:underline"
                          >
                            Add alias
                          </button>
                          <button
                            onClick={() => dismissReport(r.promptId, r.guess)}
                            className="text-xs text-muted hover:text-danger hover:underline"
                          >
                            Dismiss
                          </button>
                        </td>
                      </tr>
                      {isAccepting && acceptDraft && (
                        <tr className="border-b border-card-border/50 bg-card/70">
                          <td colSpan={5} className="px-4 py-3">
                            <div className="flex flex-wrap items-end gap-3">
                              <div className="flex-1 min-w-[160px]">
                                <label className="block text-[11px] text-muted mb-1">
                                  Answer Name
                                </label>
                                <input
                                  type="text"
                                  value={acceptDraft.canonical}
                                  onChange={(e) =>
                                    setAcceptDraft({
                                      ...acceptDraft,
                                      canonical: e.target.value,
                                    })
                                  }
                                  className="w-full rounded border border-card-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-accent-secondary focus:outline-none"
                                />
                              </div>
                              <div className="w-40">
                                <label className="block text-[11px] text-muted mb-1">
                                  Tier
                                </label>
                                <select
                                  value={acceptDraft.fame}
                                  onChange={(e) =>
                                    setAcceptDraft({
                                      ...acceptDraft,
                                      fame: Number(e.target.value),
                                    })
                                  }
                                  className="w-full rounded border border-card-border bg-background px-2 py-1.5 text-xs text-foreground focus:border-accent-secondary focus:outline-none"
                                >
                                  {TIER_OPTIONS.map((opt) => (
                                    <option key={opt.fame} value={opt.fame}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="flex-1 min-w-[160px]">
                                <label className="block text-[11px] text-muted mb-1">
                                  Extra Aliases (comma-separated, optional)
                                </label>
                                <input
                                  type="text"
                                  value={acceptDraft.aliasesText}
                                  onChange={(e) =>
                                    setAcceptDraft({
                                      ...acceptDraft,
                                      aliasesText: e.target.value,
                                    })
                                  }
                                  placeholder="e.g. nickname, short form"
                                  className="w-full rounded border border-card-border bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-dim focus:border-accent-secondary focus:outline-none"
                                />
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={submitAcceptAnswer}
                                  disabled={savingAccept || !acceptDraft.canonical.trim()}
                                  className="rounded bg-success/20 px-3 py-1.5 text-xs font-semibold text-success hover:bg-success/30 disabled:opacity-40"
                                >
                                  {savingAccept ? "Saving..." : "Save & Go Live"}
                                </button>
                                <button
                                  onClick={() => setAcceptDraft(null)}
                                  className="rounded border border-card-border px-2.5 py-1.5 text-xs text-muted hover:text-foreground"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : reportsLoaded ? (
          <p className="text-xs text-dim">No unresolved reports.</p>
        ) : null}
      </section>

      {/* Live Admin-Added Answers */}
      {liveAddedAnswers.length > 0 && (
        <section className="mt-8">
          <div className="flex items-center gap-3 mb-3">
            <h2 className="font-title text-lg font-bold text-foreground">
              Live Added Answers
            </h2>
            <span className="text-xs text-dim">
              ({liveAddedAnswers.length} active without redeploy)
            </span>
          </div>
          <div className="rounded-lg border border-card-border overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-card-border bg-card/50">
                  <th className="px-4 py-2 text-left text-xs text-muted font-medium">Prompt</th>
                  <th className="px-4 py-2 text-left text-xs text-muted font-medium">Answer</th>
                  <th className="px-4 py-2 text-left text-xs text-muted font-medium">Tier</th>
                  <th className="px-4 py-2 text-left text-xs text-muted font-medium">Aliases</th>
                  <th className="px-4 py-2 text-right text-xs text-muted font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {liveAddedAnswers.map((a) => (
                  <tr key={a.id} className="border-b border-card-border/50 last:border-0">
                    <td className="px-4 py-2 text-muted text-xs">{a.promptId}</td>
                    <td className="px-4 py-2 text-foreground font-medium">{a.canonical}</td>
                    <td className="px-4 py-2 text-xs text-accent">
                      {FAME_LABEL[a.fame] ?? `Fame ${a.fame}`}
                    </td>
                    <td className="px-4 py-2 text-xs text-dim">
                      {a.aliases.length > 0 ? a.aliases.join(", ") : "—"}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <button
                        onClick={() => deleteLiveAnswer(a)}
                        className="text-xs text-muted hover:text-danger hover:underline"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Player Question Suggestions */}
      <section className="mt-8">
        <div className="flex items-center gap-3 mb-3">
          <h2 className="font-title text-lg font-bold text-foreground">
            Question Ideas
          </h2>
          <button
            onClick={fetchSuggestions}
            disabled={loading}
            className="rounded-lg bg-accent/15 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent/25 disabled:opacity-40"
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
        {suggestions.length > 0 ? (
          <div className="rounded-lg border border-card-border overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-card-border bg-card/50">
                  <th className="px-4 py-2 text-left text-xs text-muted font-medium">Question Idea</th>
                  <th className="px-4 py-2 text-left text-xs text-muted font-medium">Example Answers</th>
                  <th className="px-4 py-2 text-right text-xs text-muted font-medium">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {suggestions.map((s) => (
                  <tr key={s.id} className="border-b border-card-border/50 last:border-0">
                    <td className="px-4 py-2 text-foreground">{s.promptText}</td>
                    <td className="px-4 py-2 text-muted text-xs">{s.exampleAnswers || "—"}</td>
                    <td className="px-4 py-2 text-right text-xs text-dim tabular-nums">
                      {new Date(s.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : suggestionsLoaded ? (
          <p className="text-xs text-dim">No question ideas yet.</p>
        ) : null}
      </section>
    </main>
  );
}
