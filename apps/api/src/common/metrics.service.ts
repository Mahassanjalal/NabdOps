import { Injectable } from '@nestjs/common';

type RouteStats = { count: number; errors: number; totalMs: number; maxMs: number; samples: number[] };

const MAX_SAMPLES = 5000;
const MAX_ROUTE_SAMPLES = 1000;
const IGNORED_PREFIXES = ['/api/metrics'];

function percentile(sorted: number[], p: number) {
  if (!sorted.length) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[index] * 100) / 100;
}

@Injectable()
export class MetricsService {
  private readonly startedAt = Date.now();
  private requests = 0;
  private errors4xx = 0;
  private errors5xx = 0;
  private totalMs = 0;
  private readonly samples: number[] = [];
  private readonly routes = new Map<string, RouteStats>();

  record(route: string, status: number, durationMs: number) {
    if (IGNORED_PREFIXES.some(prefix => route.startsWith(prefix))) return;
    const ms = Number.isFinite(durationMs) ? Math.max(0, durationMs) : 0;
    this.requests++;
    this.totalMs += ms;
    if (status >= 500) this.errors5xx++;
    else if (status >= 400) this.errors4xx++;
    this.samples.push(ms);
    if (this.samples.length > MAX_SAMPLES) this.samples.splice(0, this.samples.length - MAX_SAMPLES);
    let stats = this.routes.get(route);
    if (!stats) {
      stats = { count: 0, errors: 0, totalMs: 0, maxMs: 0, samples: [] };
      this.routes.set(route, stats);
    }
    stats.count++;
    if (status >= 500) stats.errors++;
    stats.totalMs += ms;
    stats.maxMs = Math.max(stats.maxMs, ms);
    stats.samples.push(ms);
    if (stats.samples.length > MAX_ROUTE_SAMPLES) stats.samples.splice(0, stats.samples.length - MAX_ROUTE_SAMPLES);
    if (this.routes.size > 300) {
      const oldest = this.routes.keys().next().value;
      if (oldest !== undefined) this.routes.delete(oldest);
    }
  }

  snapshot() {
    const sorted = [...this.samples].sort((a, b) => a - b);
    const uptimeSeconds = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
    const memory = process.memoryUsage();
    const routes = [...this.routes.entries()]
      .map(([route, stats]) => {
        const routeSorted = [...stats.samples].sort((a, b) => a - b);
        return {
          route,
          requests: stats.count,
          errors: stats.errors,
          avgMs: Math.round((stats.totalMs / stats.count) * 100) / 100,
          p50Ms: percentile(routeSorted, 50),
          p95Ms: percentile(routeSorted, 95),
          p99Ms: percentile(routeSorted, 99),
          maxMs: Math.round(stats.maxMs * 100) / 100
        };
      })
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 25);
    return {
      generatedAt: new Date().toISOString(),
      uptimeSeconds,
      requests: {
        total: this.requests,
        errors4xx: this.errors4xx,
        errors5xx: this.errors5xx,
        errorRatePercent: this.requests ? Math.round(((this.errors4xx + this.errors5xx) / this.requests) * 10000) / 100 : 0,
        serverErrorRatePercent: this.requests ? Math.round((this.errors5xx / this.requests) * 10000) / 100 : 0,
        throughputPerMinute: Math.round((this.requests / uptimeSeconds) * 60 * 100) / 100
      },
      latencyMs: {
        p50: percentile(sorted, 50),
        p95: percentile(sorted, 95),
        p99: percentile(sorted, 99),
        avg: this.requests ? Math.round((this.totalMs / this.requests) * 100) / 100 : 0,
        max: sorted.length ? sorted[sorted.length - 1] : 0
      },
      routes,
      memory: {
        rssMb: Math.round(memory.rss / 1024 / 1024 * 10) / 10,
        heapUsedMb: Math.round(memory.heapUsed / 1024 / 1024 * 10) / 10
      }
    };
  }
}
