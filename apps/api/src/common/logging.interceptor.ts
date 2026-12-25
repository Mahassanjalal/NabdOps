import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { MetricsService } from './metrics.service';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(private readonly metrics?: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const started = Number(req.startTime ? Number(process.hrtime.bigint() - req.startTime) / 1e6 : Date.now());
    const base = () => ({
      level: 'info',
      service: 'signeva-api',
      requestId: req.requestId,
      traceId: req.traceId,
      userId: req.user?.id,
      method: req.method,
      path: req.route?.path ? `${req.baseUrl || ''}${req.route.path}` : String(req.originalUrl || req.url || '').split('?')[0],
      timestamp: new Date().toISOString()
    });
    const elapsed = () => Math.round((req.startTime ? Number(process.hrtime.bigint() - req.startTime) / 1e6 : Date.now() - started) * 100) / 100;
    const metricRoute = req.route?.path ? `${req.baseUrl || ''}${req.route.path}` : 'unmatched';
    return next.handle().pipe(
      tap(() => {
        const durationMs = elapsed();
        this.metrics?.record(metricRoute, res.statusCode, durationMs);
        // eslint-disable-next-line no-console
        console.log(JSON.stringify({ ...base(), status: res.statusCode, durationMs }));
      }),
      catchError(error => {
        const status = typeof error?.getStatus === 'function' ? error.getStatus() : 500;
        const durationMs = elapsed();
        this.metrics?.record(metricRoute, status, durationMs);
        // eslint-disable-next-line no-console
        console.log(JSON.stringify({ ...base(), level: status >= 500 ? 'error' : 'warn', status, durationMs, error: String(error?.message || error).slice(0, 300) }));
        throw error;
      })
    );
  }
}
