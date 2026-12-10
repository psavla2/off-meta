import { Ratelimit } from "@upstash/ratelimit";
import { redis } from "./client";

export type RateLimitScope =
  | "guess"
  | "run_start"
  | "report"
  | "suggest"
  | "admin_auth";

/** Rate limit guesses: 20 guesses per 10-second sliding window per device */
export const guessRateLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(20, "10 s"),
  prefix: "rl:guess",
});

/** Rate limit run starts: 20 runs per 10 minutes per IP/device */
export const runStartRateLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(20, "10 m"),
  prefix: "rl:run_start",
});

/** Rate limit "This should count" reports: 10 per 5 minutes */
export const reportRateLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, "5 m"),
  prefix: "rl:report",
});

/** Rate limit question suggestions: 5 per 10 minutes */
export const suggestRateLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, "10 m"),
  prefix: "rl:suggest",
});

/** Rate limit failed admin auth attempts: 10 per 15 minutes per IP */
export const adminAuthRateLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, "15 m"),
  prefix: "rl:admin_auth",
});

export function getRateLimiter(scope: RateLimitScope): Ratelimit {
  switch (scope) {
    case "run_start":
      return runStartRateLimit;
    case "report":
      return reportRateLimit;
    case "suggest":
      return suggestRateLimit;
    case "admin_auth":
      return adminAuthRateLimit;
    case "guess":
    default:
      return guessRateLimit;
  }
}
