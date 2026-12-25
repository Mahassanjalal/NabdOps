import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { CacheService } from './cache.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Invalidates organization-scoped cached reads after any successful workspace mutation. */
@Injectable()
export class CacheInvalidationInterceptor implements NestInterceptor {
  constructor(private readonly cache: CacheService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') return next.handle();
    const req: any = context.switchToHttp().getRequest();
    const orgId = req.params?.orgId;
    if (!orgId || SAFE_METHODS.has(String(req.method || '').toUpperCase())) return next.handle();
    return next.handle().pipe(
      mergeMap(async (result) => {
        await this.cache.invalidateOrg(String(orgId));
        return result;
      })
    );
  }
}
