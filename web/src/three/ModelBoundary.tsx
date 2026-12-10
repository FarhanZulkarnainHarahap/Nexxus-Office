"use client";

import { Component, type ReactNode } from "react";

/**
 * Error boundary for 3D content. A model that fails to load or decode (404, blocked decoder, corrupt
 * GLB) throws from useGLTF; without a boundary that error unmounts the whole app ("This page couldn't
 * load"). With it, only this subtree is replaced by `fallback` (a procedural stand-in or nothing).
 * `resetKey` retries after it changes (e.g. a different URL or level of detail).
 *
 * `onRetry` makes a failure temporary: a busy server (HTTP 503/429) or a dropped connection must not
 * leave a placeholder box for the rest of the session. After each failure the fallback is shown, then
 * `onRetry` runs (it must drop the cached error, e.g. useGLTF.clear(url)) and the children mount again —
 * up to RETRY_DELAYS.length times per resetKey.
 */
type Props = { children: ReactNode; fallback?: ReactNode; label?: string; resetKey?: unknown; onRetry?: () => void };
type State = { failed: boolean };

export const RETRY_DELAYS = [2_000, 6_000, 15_000];
const warned = new Set<string>();

export class ModelBoundary extends Component<Props, State> {
  state: State = { failed: false };
  private attempts = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    const { onRetry } = this.props;
    if (onRetry && this.attempts < RETRY_DELAYS.length) {
      const delay = RETRY_DELAYS[this.attempts++]!;
      this.clearTimer();
      this.timer = setTimeout(() => {
        this.timer = null;
        onRetry();
        this.setState({ failed: false });
      }, delay);
      return;
    }
    const key = `${this.props.label ?? "model"}:${String(this.props.resetKey ?? "")}`;
    if (warned.has(key)) return;
    warned.add(key);
    console.warn(`[3d] ${this.props.label ?? "model"} failed to load; showing a fallback instead.`, error);
  }

  componentDidUpdate(prev: Props) {
    if (prev.resetKey !== this.props.resetKey) {
      this.attempts = 0;
      this.clearTimer();
      if (this.state.failed) this.setState({ failed: false });
    }
  }

  componentWillUnmount() {
    this.clearTimer();
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
