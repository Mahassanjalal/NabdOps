import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const started = Date.now();
    return next.handle().pipe(tap(() => {
      const res = context.switchToHttp().getResponse();
      // eslint-disable-next-line no-console
      console.log(`${req.method} ${req.url} ${res.statusCode} ${Date.now() - started}ms`);
    }));
  }
}