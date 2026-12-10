import { describe, expect, it, vi } from "vitest";
import { ModelBoundary } from "@/three/ModelBoundary";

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
});
