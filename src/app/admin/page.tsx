"use client";

import { useState, useCallback, useEffect } from "react";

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

interface QuestionSuggestion {
  id: number;
  promptText: string;
  exampleAnswers: string | null;
  createdAt: string;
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
  const [suggestions, setSuggestions] = useState<QuestionSuggestion[]>([]);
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
        }
      } catch (err) {
        console.error(err);
      }
    },
    [packId, promptId, authHeader, fetchRejected]
  );

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/reports", {
        headers: { Authorization: authHeader },
      });
      if (res.status === 401 || res.status === 403) {
        setAuthed(false);
        return;
      }
      const data = await res.json();
      setAnswerReports(data.reports || []);
      setReportsLoaded(true);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [authHeader]);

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

  // Auto-load player reports and question ideas once logged in
  useEffect(() => {
    if (!authed) return;
    fetchReports();
    fetchSuggestions();
  }, [authed, fetchReports, fetchSuggestions]);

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
        <div className="flex items-center gap-3 mb-3">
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
                {answerReports.map((r, i) => (
                  <tr key={i} className="border-b border-card-border/50 last:border-0">
                    <td className="px-4 py-2 text-muted text-xs">{r.promptId}</td>
                    <td className="px-4 py-2 text-foreground">{r.guess}</td>
                    <td className="px-4 py-2 text-right tabular-nums font-semibold text-accent">{r.count}</td>
                    <td className="px-4 py-2 text-right text-xs text-dim tabular-nums">
                      {r.lastReported ? new Date(r.lastReported).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <button
                        onClick={() => {
                          const canonical = window.prompt(`Add "${r.guess}" as alias for which answer?`);
                          if (canonical) addAlias(canonical, r.guess, r.promptId);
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
        ) : reportsLoaded ? (
          <p className="text-xs text-dim">No reports yet.</p>
        ) : null}
      </section>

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
