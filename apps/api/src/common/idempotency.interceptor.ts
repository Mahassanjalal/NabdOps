import { BadRequestException, CallHandler, ConflictException, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { createHash } from 'crypto';
import { Observable, from, of, throwError } from 'rxjs';
import { catchError, concatMap, switchMap } from 'rxjs/operators';
import { PrismaService } from '../prisma.module';

const MUTATING = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
const TTL_MS = 24 * 60 * 60 * 1000;

type BeginResult = { replay: true; status: number; body: any } | { replay: false; recordId: string };

/**
 * Supports the Idempotency-Key header on authenticated mutating requests.
 * The first request executes; concurrent duplicates get 409; completed duplicates replay the stored response.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private lastCleanup = 0;
  constructor(private readonly db: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') return next.handle();
    const http = context.switchToHttp();
    const req: any = http.getRequest();
    const res: any = http.getResponse();
    if (!MUTATING.has(req.method)) return next.handle();
    // Auth bootstrap endpoints set cookies; replaying a stored body would not set them.
    const path = String(req.originalUrl || req.url || '').split('?')[0];
    if (path.startsWith('/api/auth/') || path === '/api/integrations/oauth/callback' || /^\/api\/auth\/saml\/[^/]+\/acs$/.test(path)) return next.handle();
    const rawHeader = req.headers['idempotency-key'];
    const header = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!header) return next.handle();
    const clientKey = String(header).trim();
    if (!clientKey || clientKey.length > 200) throw new BadRequestException('Idempotency-Key must be between 1 and 200 characters');
    const userId = req.user?.id;
    if (!userId) return next.handle();

    const actor = `user:${userId}`;
    const scopeKey = `${actor}:${req.method}:${path}:${clientKey}`.slice(0, 500);
    const requestHash = createHash('sha256').update(`${req.method}:${path}:${JSON.stringify(req.body ?? {})}`).digest('hex');

    return from(this.begin(actor, scopeKey, req.method, path, requestHash)).pipe(
      switchMap((state: BeginResult) => {
        if (state.replay) {
          res.status(state.status);
          return of(state.body);
        }
        const recordId = (state as { recordId: string }).recordId;
        return next.handle().pipe(
          switchMap(async (result) => {
            await this.complete(recordId, res.statusCode, result);
            return result;
          }),
          catchError((error) => from(this.abort(recordId)).pipe(concatMap(() => throwError(() => error))))
        );
      })
    );
  }

  private async begin(actor: string, scopeKey: string, method: string, path: string, requestHash: string): Promise<BeginResult> {
    const now = Date.now();
    if (now - this.lastCleanup > 60000) {
      this.lastCleanup = now;
      await this.db.idempotencyKey.deleteMany({ where: { expiresAt: { lt: new Date(now) } } }).catch(() => undefined);
    }
    const existing = await this.db.idempotencyKey.findUnique({ where: { scopeKey } });
    if (existing) {
      if (existing.expiresAt.getTime() <= now) {
        await this.db.idempotencyKey.delete({ where: { id: existing.id } }).catch(() => undefined);
      } else return this.fromExisting(existing, requestHash);
    }
    try {
      const created = await this.db.idempotencyKey.create({
        data: { scopeKey, userId: actor.replace(/^user:/, ''), method, path, requestHash, status: 'IN_PROGRESS', expiresAt: new Date(now + TTL_MS) }
      });
      return { replay: false, recordId: created.id };
    } catch (error: any) {
      if (error?.code !== 'P2002') throw error;
      const raced = await this.db.idempotencyKey.findUnique({ where: { scopeKey } });
      if (!raced) throw new ConflictException('Could not reserve this Idempotency-Key. Retry the request.');
      return this.fromExisting(raced, requestHash);
    }
  }

  private fromExisting(existing: any, requestHash: string): BeginResult {
    if (existing.requestHash !== requestHash) throw new ConflictException('This Idempotency-Key was already used with a different request');
    if (existing.status === 'COMPLETED') return { replay: true, status: existing.responseStatus || 200, body: existing.responseBody };
    throw new ConflictException('A request with this Idempotency-Key is already in progress');
  }

  private async complete(recordId: string, statusCode: number, result: any) {
    try {
      const body = result === undefined ? null : JSON.parse(JSON.stringify(result));
      await this.db.idempotencyKey.update({ where: { id: recordId }, data: { status: 'COMPLETED', responseStatus: statusCode, responseBody: body } });
    } catch {
      await this.abort(recordId);
    }
  }

  private async abort(recordId: string) {
    await this.db.idempotencyKey.deleteMany({ where: { id: recordId, status: 'IN_PROGRESS' } }).catch(() => undefined);
  }
}
