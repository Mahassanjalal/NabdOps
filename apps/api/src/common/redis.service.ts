import { Injectable, OnModuleDestroy } from '@nestjs/common';

/** Optional Redis client. Everything fails open: if REDIS_URL is absent or Redis is down, callers use local fallbacks. */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private client: any = null;
  private ready = false;

  constructor() {
    const url = process.env.REDIS_URL;
    if (!url) return;
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const Redis = require('ioredis');
      this.client = new Redis(url, {
        lazyConnect: true,
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
        connectTimeout: 1500,
        retryStrategy: () => null
      });
      this.client.on('error', () => undefined);
      this.client.connect().then(() => { this.ready = true; }).catch(() => { this.ready = false; });
    } catch {
      this.client = null;
    }
  }

  get enabled() { return !!this.client && this.ready; }

  async get(key: string): Promise<string | null> {
    if (!this.enabled) return null;
    try { return await this.client.get(key); } catch { return null; }
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    if (!this.enabled) return false;
    try { await this.client.set(key, value, 'EX', Math.max(1, Math.ceil(ttlSeconds))); return true; } catch { return false; }
  }

  async del(key: string): Promise<boolean> {
    if (!this.enabled) return false;
    try { await this.client.del(key); return true; } catch { return false; }
  }

  async incr(key: string): Promise<number | null> {
    if (!this.enabled) return null;
    try { return Number(await this.client.incr(key)); } catch { return null; }
  }

  async eval(script: string, keys: string[], args: (string | number)[]): Promise<any> {
    if (!this.enabled) return null;
    try { return await this.client.eval(script, keys.length, ...keys, ...args.map(String)); } catch { return null; }
  }

  async onModuleDestroy() {
    if (!this.client) return;
    try { await this.client.quit(); } catch { try { this.client.disconnect(); } catch { /* already closed */ } }
  }
}
