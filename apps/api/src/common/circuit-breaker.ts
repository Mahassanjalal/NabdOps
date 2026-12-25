export class CircuitOpenError extends Error {
  constructor(public readonly breakerName: string, public readonly retryAfterMs: number) {
    super(`Circuit ${breakerName} is open. Retry after ${Math.ceil(retryAfterMs / 1000)}s.`);
    this.name = 'CircuitOpenError';
  }
}

type BreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

class CircuitBreaker {
  state: BreakerState = 'CLOSED';
  failures = 0;
  openedAt = 0;
  openUntil = 0;
  probeInFlight = false;
  totalOpened = 0;
  lastFailureAt: string | null = null;

  constructor(readonly name: string, readonly failureThreshold = 5, readonly resetTimeoutMs = 30000) {}

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    const now = Date.now();
    if (this.state === 'OPEN') {
      if (now < this.openUntil) throw new CircuitOpenError(this.name, this.openUntil - now);
      this.state = 'HALF_OPEN';
      this.probeInFlight = false;
    }
    if (this.state === 'HALF_OPEN') {
      if (this.probeInFlight) throw new CircuitOpenError(this.name, Math.max(1000, this.openUntil - now));
      this.probeInFlight = true;
    }
    try {
      const result = await fn();
      this.failures = 0;
      this.state = 'CLOSED';
      this.probeInFlight = false;
      return result;
    } catch (error) {
      this.failures++;
      this.lastFailureAt = new Date().toISOString();
      if (this.state === 'HALF_OPEN' || this.failures >= this.failureThreshold) {
        this.state = 'OPEN';
        this.openedAt = Date.now();
        this.openUntil = this.openedAt + this.resetTimeoutMs;
        this.totalOpened++;
      }
      this.probeInFlight = false;
      throw error;
    }
  }

  snapshot() {
    return {
      name: this.name,
      state: this.state,
      failures: this.failures,
      openUntil: this.openUntil ? new Date(this.openUntil).toISOString() : null,
      totalOpened: this.totalOpened,
      lastFailureAt: this.lastFailureAt
    };
  }
}

const registry = new Map<string, CircuitBreaker>();

export function getBreaker(name: string, failureThreshold = 5, resetTimeoutMs = 30000) {
  let breaker = registry.get(name);
  if (!breaker) {
    breaker = new CircuitBreaker(name, failureThreshold, resetTimeoutMs);
    registry.set(name, breaker);
  }
  return breaker;
}

export function circuitBreakerSnapshot() {
  return [...registry.values()].map(b => b.snapshot());
}
