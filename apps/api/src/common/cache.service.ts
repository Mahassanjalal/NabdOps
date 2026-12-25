import { Injectable } from '@nestjs/common';
import { RedisService } from './redis.service';

type MemoryEntry = { value: any; expiresAt: number };

const CACHE_PREFIX = 'signeva:cache:v1';
const MAX_MEMORY_ENTRIES = 2000;

/**
 * Organization-scoped cache with versioned keys, TTLs, local single-flight and optional Redis.
 * Redis failures fall back to per-instance memory (bounded by TTL); mutations bump the org version.
 */
@Injectable()
export class CacheService {
  private readonly memory = new Map<string, MemoryEntry>();
  private readonly localVersions = new Map<string, number>();
  private readonly inflight = new Map<string, Promise<any>>();
  private lastSweep = 0;
  hits = 0;
  misses = 0;

  constructor(private readonly redis: RedisService) {}

  private versionKey(orgId: string) { return `${CACHE_PREFIX}:version:${orgId}`; }

  private async versionFor(orgId: string): Promise<number> {
    let version = this.localVersions.get(orgId) ?? 0;
    if (this.redis.enabled) {
      const raw = await this.redis.get(this.versionKey(orgId));
      const remote = raw === null ? NaN : Number(raw);
      if (Number.isFinite(remote) && remote > version) {
        version = remote;
        this.localVersions.set(orgId, version);
      }
    }
    return version;
  }

  async invalidateOrg(orgId: string) {
    if (!orgId) return;
    const current = await this.versionFor(orgId);
    let next = current + 1;
    if (this.redis.enabled) {
      const bumped = await this.redis.incr(this.versionKey(orgId));
      if (bumped !== null && Number.isFinite(bumped)) next = Math.max(next, bumped);
    }
    this.localVersions.set(orgId, next);
    if (this.localVersions.size > 5000) this.localVersions.clear();
    const prefix = `${CACHE_PREFIX}:${orgId}:`;
    for (const key of this.memory.keys()) if (key.startsWith(prefix)) this.memory.delete(key);
  }

  async getOrSet<T>(orgId: string, key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
    const version = await this.versionFor(orgId);
    const fullKey = `${CACHE_PREFIX}:${orgId}:${version}:${key}`;
    const now = Date.now();
    const local = this.memory.get(fullKey);
    if (local && local.expiresAt > now) {
      this.hits++;
      return local.value as T;
    }
    if (local) this.memory.delete(fullKey);

    if (this.redis.enabled) {
      const cached = await this.redis.get(fullKey);
      if (cached !== null) {
        try {
          const parsed = JSON.parse(cached);
          this.remember(fullKey, parsed.v, ttlSeconds);
          this.hits++;
          return parsed.v as T;
        } catch {
          await this.redis.del(fullKey);
        }
      }
    }

    const pending = this.inflight.get(fullKey);
    if (pending) return pending as Promise<T>;
    this.misses++;
    const promise = (async () => {
      const value = await loader();
      await this.remember(fullKey, value, ttlSeconds);
      if (this.redis.enabled) {
        try { await this.redis.set(fullKey, JSON.stringify({ v: value }), ttlSeconds); } catch { /* cache best-effort */ }
      }
      return value;
    })();
    this.inflight.set(fullKey, promise);
    try {
      return await promise;
    } finally {
      this.inflight.delete(fullKey);
    }
  }

  private remember(key: string, value: any, ttlSeconds: number) {
    const now = Date.now();
    if (now - this.lastSweep > 60000 || this.memory.size >= MAX_MEMORY_ENTRIES) {
      this.lastSweep = now;
      for (const [k, entry] of this.memory) if (entry.expiresAt <= now) this.memory.delete(k);
      if (this.memory.size >= MAX_MEMORY_ENTRIES) {
        const oldest = this.memory.keys().next().value;
        if (oldest !== undefined) this.memory.delete(oldest);
      }
    }
    this.memory.set(key, { value, expiresAt: now + ttlSeconds * 1000 });
  }
}
