import { Controller, Get, NotFoundException, Query, Req, Res, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import { MetricsService } from './common/metrics.service';
import { CacheService } from './common/cache.service';
import { circuitBreakerSnapshot } from './common/circuit-breaker';

function sameToken(expected: string, provided: string) {
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

function renderPrometheus(snapshot: any, cache: any) {
  const lines: string[] = [];
  const add = (name: string, value: number, labels = '') => lines.push(`signeva_${name}${labels} ${value}`);
  add('uptime_seconds', snapshot.uptimeSeconds);
  add('http_requests_total', snapshot.requests.total);
  add('http_errors_total', snapshot.requests.errors4xx, '{type="4xx"}');
  add('http_errors_total', snapshot.requests.errors5xx, '{type="5xx"}');
  add('http_latency_ms', snapshot.latencyMs.p50, '{quantile="0.5"}');
  add('http_latency_ms', snapshot.latencyMs.p95, '{quantile="0.95"}');
  add('http_latency_ms', snapshot.latencyMs.p99, '{quantile="0.99"}');
  add('http_latency_ms_avg', snapshot.latencyMs.avg);
  for (const route of snapshot.routes) {
    const safe = route.route.replace(/[^a-zA-Z0-9_:/.-]/g, '_');
    lines.push(`signeva_route_requests_total{route="${safe}"} ${route.requests}`);
    lines.push(`signeva_route_latency_ms{route="${safe}",quantile="0.95"} ${route.p95Ms}`);
  }
  lines.push(`signeva_cache_hits_total ${cache.hits}`);
  lines.push(`signeva_cache_misses_total ${cache.misses}`);
  lines.push(`signeva_memory_heap_used_bytes ${Math.round(snapshot.memory.heapUsedMb * 1024 * 1024)}`);
  for (const breaker of circuitBreakerSnapshot()) {
    lines.push(`signeva_circuit_breaker_open{name="${breaker.name}"} ${breaker.state === 'OPEN' ? 1 : 0}`);
  }
  return lines.join('\n') + '\n';
}

@Controller('metrics')
export class MetricsController {
  constructor(private readonly metrics: MetricsService, private readonly cache: CacheService) {}

  @Get()
  async scrape(@Req() req: any, @Res() res: any, @Query('format') format?: string) {
    const token = process.env.METRICS_TOKEN;
    if (token) {
      const header = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '');
      const provided = header || String(req.query?.token || '');
      if (!sameToken(token, provided)) throw new UnauthorizedException('Metrics token is required');
    } else if (process.env.NODE_ENV === 'production') {
      throw new NotFoundException();
    }
    const snapshot = this.metrics.snapshot();
    const cache = { hits: this.cache.hits, misses: this.cache.misses };
    if (format === 'json') return res.json({ ...snapshot, cache, circuitBreakers: circuitBreakerSnapshot() });
    res.type('text/plain; charset=utf-8').send(renderPrometheus(snapshot, cache));
  }
}
