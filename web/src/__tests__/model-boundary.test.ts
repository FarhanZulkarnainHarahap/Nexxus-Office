import { describe, expect, it, vi } from "vitest";
import { ModelBoundary, RETRY_DELAYS } from "@/three/ModelBoundary";

const child = "model";
const fallback = "procedural";

function make(props: Partial<ConstructorParameters<typeof ModelBoundary>[0]> = {}) {
  const b = new ModelBoundary({ children: child, fallback, label: "chair", resetKey: "/a.glb", ...props });
  b.setState = ((s: object) => Object.assign(b.state, s)) as typeof b.setState;
  return b;
}

describe("ModelBoundary", () => {
  it("renders its children until a model fails", () => {
    expect(make().render()).toBe(child);
  });

  it("switches to the fallback when a child throws (e.g. a GLB that can't load)", () => {
    const b = make();
    Object.assign(b.state, ModelBoundary.getDerivedStateFromError());
    expect(b.render()).toBe(fallback);
  });

  it("renders nothing when no fallback is given", () => {
    const b = make({ fallback: undefined });
    Object.assign(b.state, ModelBoundary.getDerivedStateFromError());
    expect(b.render()).toBeNull();
  });

  it("retries when the reset key changes (another URL or detail level)", () => {
    const b = make();
    Object.assign(b.state, ModelBoundary.getDerivedStateFromError());
    const prev = b.props;
    (b as { props: typeof prev }).props = { ...prev, resetKey: "/a.lod1.glb" };
    b.componentDidUpdate(prev);
    expect(b.render()).toBe(child);
  });

  it("warns once per model instead of flooding the console", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const b = make({ label: "desk", resetKey: "/desk.glb" });
    b.componentDidCatch(new Error("blocked"));
    b.componentDidCatch(new Error("blocked"));
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("retries a failed model after a delay (e.g. a 503 from a busy server) and gives up after a few tries", () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const onRetry = vi.fn();
    const b = make({ label: "sofa", resetKey: "/sofa.glb", onRetry });
    for (const [i, delay] of RETRY_DELAYS.entries()) {
      Object.assign(b.state, ModelBoundary.getDerivedStateFromError());
      b.componentDidCatch(new Error("HTTP 503"));
      expect(b.render()).toBe(fallback);
      vi.advanceTimersByTime(delay);
      expect(onRetry).toHaveBeenCalledTimes(i + 1);
      expect(b.render()).toBe(child);
    }
    Object.assign(b.state, ModelBoundary.getDerivedStateFromError());
    b.componentDidCatch(new Error("HTTP 503"));
    vi.advanceTimersByTime(60_000);
    expect(onRetry).toHaveBeenCalledTimes(RETRY_DELAYS.length);
    expect(b.render()).toBe(fallback);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
    vi.useRealTimers();
  });

  it("cancels a pending retry when unmounted", () => {
    vi.useFakeTimers();
    const onRetry = vi.fn();
    const b = make({ onRetry });
    Object.assign(b.state, ModelBoundary.getDerivedStateFromError());
    b.componentDidCatch(new Error("offline"));
    b.componentWillUnmount();
    vi.advanceTimersByTime(60_000);
    expect(onRetry).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
