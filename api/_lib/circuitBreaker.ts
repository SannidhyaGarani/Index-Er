export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

/**
 * Lightweight circuit breaker for external providers (WhatsApp, SMS, Payment Gateways).
 */
export class CircuitBreaker {
  private failures = 0;
  private state: CircuitState = 'CLOSED';
  private openedAt = 0;

  constructor(
    private readonly failureThreshold = 5,
    private readonly cooldownMs = 30_000
  ) {}

  getState(nowMs = Date.now()): CircuitState {
    if (this.state === 'OPEN' && nowMs - this.openedAt >= this.cooldownMs) {
      this.state = 'HALF_OPEN';
    }
    return this.state;
  }

  async execute<T>(fn: () => Promise<T>, nowMs = Date.now()): Promise<T> {
    const current = this.getState(nowMs);
    if (current === 'OPEN') {
      throw new Error('Circuit breaker OPEN: external service temporarily paused.');
    }
    try {
      const result = await fn();
      this.failures = 0;
      this.state = 'CLOSED';
      return result;
    } catch (err) {
      this.failures += 1;
      if (this.failures >= this.failureThreshold || current === 'HALF_OPEN') {
        this.state = 'OPEN';
        this.openedAt = nowMs;
      }
      throw err;
    }
  }
}
