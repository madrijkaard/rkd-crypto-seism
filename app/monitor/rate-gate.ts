export type Sleep = (ms: number, signal?: AbortSignal) => Promise<void>;

export const defaultSleep: Sleep = (ms, signal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? new Error('aborted'));
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, Math.max(0, ms));
    const onAbort = () => {
      clearTimeout(t);
      reject(signal?.reason ?? new Error('aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });

/**
 * Trava compartilhada por todas as requisições: quando a exchange responde 429/418,
 * ninguém faz nova chamada até o horário liberado (Retry-After).
 */
export class RateGate {
  private until = 0;
  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly sleep: Sleep = defaultSleep,
  ) {}

  /** Horário (ms) até o qual as requisições estão seguradas; 0 se livre. */
  pausedUntil(): number {
    return this.until > this.now() ? this.until : 0;
  }

  pause(seconds: number): void {
    this.until = Math.max(this.until, this.now() + Math.max(0, seconds) * 1000);
  }

  async wait(signal?: AbortSignal): Promise<void> {
    while (this.now() < this.until) {
      await this.sleep(this.until - this.now(), signal);
    }
  }
}
