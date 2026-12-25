import { CallHandler, ExecutionContext, HttpException, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, from, switchMap } from 'rxjs';
import { RateLimitService, RateLimitResult } from './rate-limit.service';

function num(value: string | undefined, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

@Injectable()
export class RateLimitInterceptor implements NestInterceptor {
  constructor(private readonly limiter: RateLimitService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http' || process.env.RATE_LIMIT_ENABLED === 'false') return next.handle();
    const http = context.switchToHttp();
    const req: any = http.getRequest();
    const res: any = http.getResponse();
    return from(this.enforce(req, res)).pipe(switchMap(() => next.handle()));
  }

  private clientIp(req: any) {
    return String(req.ip || req.socket?.remoteAddress || 'unknown');
  }

  private async enforce(req: any, res: any) {
    const path = String(req.originalUrl || req.url || '').split('?')[0];
    if (path === '/api/health' || path === '/api/health/live' || path === '/api/health/ready' || path.startsWith('/api/docs') || path === '/api/metrics') return;
    const ip = this.clientIp(req);
    const actor = req.user?.id ? `user:${req.user.id}` : `ip:${ip}`;
    const globalWindow = num(process.env.RATE_LIMIT_WINDOW_MS, 5 * 60 * 1000);
    const globalLimit = num(process.env.RATE_LIMIT_MAX, 300);
    const checks: { key: string; limit: number; windowMs: number; label: string }[] = [
      { key: `global:${ip}`, limit: globalLimit, windowMs: globalWindow, label: 'global' }
    ];

    if (path.startsWith('/api/auth/')) {
      const windowMs = num(process.env.RATE_LIMIT_AUTH_WINDOW_MS, 15 * 60 * 1000);
      checks.push({ key: `auth:${ip}`, limit: num(process.env.RATE_LIMIT_AUTH_MAX, 60), windowMs, label: 'auth' });
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      if (email && path === '/api/auth/login') {
        checks.push({ key: `login-email:${email}`, limit: num(process.env.RATE_LIMIT_LOGIN_EMAIL_MAX, 10), windowMs, label: 'login-email' });
      }
    }

    const expensive = /\/assistant\/(ask|evaluate)$|\/sync$|\/reports\/(export|snapshots)$|\/auto-create-projects$|\/what-if(\/ask)?$|\/sso\/exchange$|\/integrations\/[^/]+\/test$/.test(path);
    if (expensive) {
      checks.push({ key: `expensive:${actor}`, limit: num(process.env.RATE_LIMIT_EXPENSIVE_MAX, 60), windowMs: num(process.env.RATE_LIMIT_EXPENSIVE_WINDOW_MS, 60 * 1000), label: 'expensive' });
    }

    let strictest: { result: RateLimitResult; limit: number } | null = null;
    for (const check of checks) {
      const result = await this.limiter.consume(check.key, check.limit, check.windowMs);
      if (!result.allowed) {
        res.setHeader('Retry-After', String(result.retryAfter));
        res.setHeader('RateLimit-Limit', String(check.limit));
        res.setHeader('RateLimit-Remaining', '0');
        res.setHeader('RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));
        res.setHeader('X-RateLimit-Limit', String(check.limit));
        res.setHeader('X-RateLimit-Remaining', '0');
        res.setHeader('X-RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));
        throw new HttpException({ statusCode: 429, message: `Too many requests. Retry after ${result.retryAfter} seconds.` }, 429);
      }
      if (!strictest || result.remaining < strictest.result.remaining) strictest = { result, limit: check.limit };
    }
    if (strictest) {
      res.setHeader('RateLimit-Limit', String(strictest.limit));
      res.setHeader('RateLimit-Remaining', String(strictest.result.remaining));
      res.setHeader('RateLimit-Reset', String(Math.ceil(strictest.result.resetAt / 1000)));
      res.setHeader('X-RateLimit-Limit', String(strictest.limit));
      res.setHeader('X-RateLimit-Remaining', String(strictest.result.remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(strictest.result.resetAt / 1000)));
    }
  }
}
