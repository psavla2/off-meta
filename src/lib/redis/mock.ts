/**
 * In-memory mock Redis for local development without Upstash.
 * Stores everything in Maps — resets on server restart.
 */

class MockRedis {
  private store = new Map<string, { value: string; expiresAt: number | null }>();

  async get<T = string>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    try {
      return JSON.parse(entry.value) as T;
    } catch {
      return entry.value as unknown as T;
    }
  }

  async set(
    key: string,
    value: string | number | object,
    opts?: { ex?: number }
  ): Promise<void> {
    const serialized =
      typeof value === "string" ? value : JSON.stringify(value);
    this.store.set(key, {
      value: serialized,
      expiresAt: opts?.ex ? Date.now() + opts.ex * 1000 : null,
    });
  }

  async incr(key: string): Promise<number> {
    const existing = await this.get<number>(key);
    const newValue = (existing || 0) + 1;
    await this.set(key, newValue);
    return newValue;
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  async getdel<T = string>(key: string): Promise<T | null> {
    const val = await this.get<T>(key);
    this.store.delete(key);
    return val;
  }

  async mget<T = number>(keys: string[]): Promise<(T | null)[]> {
    return Promise.all(keys.map((k) => this.get<T>(k)));
  }
}

const globalForMockRedis = globalThis as unknown as {
  __offMetaMockRedis?: MockRedis;
};

function getMockRedis(): MockRedis {
  const existing = globalForMockRedis.__offMetaMockRedis;
  if (existing && typeof existing.mget === "function") {
    return existing;
  }
  const fresh = new MockRedis();
  globalForMockRedis.__offMetaMockRedis = fresh;
  return fresh;
}

export const mockRedis = getMockRedis();

/** Mock rate limiter that always allows */
export const mockGuessRateLimit = {
  limit: async (_key: string) => ({ success: true, limit: 20, remaining: 19, reset: 0 }),
};
