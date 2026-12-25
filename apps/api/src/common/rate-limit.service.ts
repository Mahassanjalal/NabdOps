import { Injectable } from '@nestjs/common';
import { RedisService } from './redis.service';

type Bucket = { count: number; resetAt: number };
export type RateLimitResult = { allowed: boolean; remaining: number; retryAfter: number; resetAt: number };

const REDIS_SCRIPT = `local c = redis.call('INCR', KEYS[1])
if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
return {c, ttl}`;

@Injectable()
export class RateLimitService {
  private readonly buckets = new Map<string, Bucket>();
  private lastSweep = 0;

  constructor(private readonly redis: RedisService) {}

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    if (this.redis.enabled) {
      const result = await this.redis.eval(REDIS_SCRIPT, [`signeva:rl:${key}`], [windowMs]);
      if (Array.isArray(result) && result.length === 2 && Number.isFinite(Number(result[0]))) {
        const count = Number(result[0]);
        const ttl = Math.max(1, Number(result[1]));
        return { allowed: count <= limit, remaining: Math.max(0, limit - count), retryAfter: Math.max(1, Math.ceil(ttl / 1000)), resetAt: now + ttl };
      }
    }
    if (now - this.lastSweep > 60000 || this.buckets.size > 10000) {
      this.lastSweep = now;
      for (const [k, bucket] of this.buckets) if (bucket.resetAt <= now) this.buckets.delete(k);
    }
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;
    return {
      allowed: bucket.count <= limit,
      remaining: Math.max(0, limit - bucket.count),
      retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      resetAt: bucket.resetAt
    };
  }
}
