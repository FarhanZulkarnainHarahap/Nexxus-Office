import { describe, expect, it, vi } from "vitest";
import { ExecutionSequence } from "./execution-sequence";
import type { ExecutionEvent } from "@/types/api";

const event = (sequence: number) => ({ sequence } as ExecutionEvent);
describe("ExecutionSequence", () => {
  it("orders out-of-order events and deduplicates replay", () => {
    const apply = vi.fn(); const sequence = new ExecutionSequence(4, apply);
    sequence.add(event(6)); expect(sequence.hasGap()).toBe(true);
    sequence.add(event(5)); sequence.add(event(5));
    expect(apply.mock.calls.map(call => call[0].sequence)).toEqual([5, 6]);
  });
  it("advances only across an explicit retention gap", () => {
    const apply = vi.fn(); const sequence = new ExecutionSequence(1, apply);
    sequence.add(event(10)); sequence.advanceRetentionFloor(10);
    expect(sequence.last).toBe(10); expect(apply).toHaveBeenCalledOnce();
  });
});
