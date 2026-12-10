"use client";

import { Component, type ReactNode } from "react";

/**
 * Error boundary for 3D content. A model that fails to load or decode (404, blocked decoder, corrupt
 * GLB) throws from useGLTF; without a boundary that error unmounts the whole app ("This page couldn't
 * load"). With it, only this subtree is replaced by `fallback` (a procedural stand-in or nothing).
 * `resetKey` retries after it changes (e.g. a different URL or level of detail).
 */
type Props = { children: ReactNode; fallback?: ReactNode; label?: string; resetKey?: unknown };
type State = { failed: boolean };

const warned = new Set<string>();

export class ModelBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    const key = `${this.props.label ?? "model"}:${String(this.props.resetKey ?? "")}`;
    if (warned.has(key)) return;
    warned.add(key);
    console.warn(`[3d] ${this.props.label ?? "model"} failed to load; showing a fallback instead.`, error);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
