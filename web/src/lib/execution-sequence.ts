import type { ExecutionEvent } from "@/types/api";

/** Buffers out-of-order live/replay records and releases each durable sequence once. */
export class ExecutionSequence {
  private pending = new Map<number, ExecutionEvent>();
  constructor(private current: number, private readonly apply: (event: ExecutionEvent) => void) {}
  get last() { return this.current; }
  add(event: ExecutionEvent) {
    if (!Number.isSafeInteger(event.sequence) || event.sequence <= this.current) return;
    this.pending.set(event.sequence, event);
    this.drain();
  }
  advanceRetentionFloor(oldest: number | null) {
    if (oldest !== null && oldest > this.current + 1) this.current = oldest - 1;
    this.drain();
  }
  hasGap() { return this.pending.size > 0 && !this.pending.has(this.current + 1); }
  private drain() {
    for (;;) {
      const next = this.pending.get(this.current + 1);
      if (!next) return;
      this.pending.delete(next.sequence);
      this.current = next.sequence;
      this.apply(next);
    }
  }
}
