import { Injectable } from '@nestjs/common';
import { getBreaker } from './circuit-breaker';

/** Shared outbound HTTP client with timeouts and per-dependency circuit breakers. */
@Injectable()
export class ExternalHttpService {
  async fetch(name: string, url: string | URL, init: RequestInit = {}, timeoutMs = 15000): Promise<Response> {
    const breaker = getBreaker(name);
    return breaker.execute(() => fetch(url, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(timeoutMs)
    }));
  }
}
