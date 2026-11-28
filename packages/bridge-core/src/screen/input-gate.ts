import { EventEmitter } from "node:events";
import type { ControlMode, InputGateDecision, ScreenControlCommand } from "../types.js";

interface ActivePointer {
  pointerId: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Zero-flicker dual-mode gate between `view-only` and `takeover`.
 * Never restarts the underlying video/control socket; flips admission atomically
 * and synthesizes `touch-up` for any active pointers when leaving `takeover`.
 */
export class InputGate extends EventEmitter {
  private _mode: ControlMode;
  private readonly activePointers = new Map<number, ActivePointer>();

  constructor(initialMode: ControlMode = "view-only") {
    super();
    this._mode = initialMode;
  }

  get mode(): ControlMode {
    return this._mode;
  }

  get activePointerCount(): number {
    return this.activePointers.size;
  }

  /**
   * Atomically switch control mode without interrupting the screen stream.
   * Returns synthetic `touch-up` commands that MUST be flushed to the device
   * when leaving `takeover` so no drag/press gets stuck on Android.
   */
  setMode(
    nextMode: ControlMode,
    flushRelease?: (cmd: Extract<ScreenControlCommand, { type: "touch-up" }>) => void
  ): Extract<ScreenControlCommand, { type: "touch-up" }>[] {
    if (nextMode === this._mode) return [];
    const releases: Extract<ScreenControlCommand, { type: "touch-up" }>[] = [];
    if (this._mode === "takeover" && nextMode === "view-only") {
      for (const ptr of this.activePointers.values()) {
        const up: Extract<ScreenControlCommand, { type: "touch-up" }> = {
          type: "touch-up",
          pointerId: ptr.pointerId,
          x: ptr.x,
          y: ptr.y,
          width: ptr.width,
          height: ptr.height,
        };
        releases.push(up);
        try {
          flushRelease?.(up);
        } catch {
          // Best-effort release; do not block mode switch.
        }
      }
      this.activePointers.clear();
    }
    this._mode = nextMode;
    this.emit("mode-changed", nextMode);
    return releases;
  }

  /**
   * Check whether a control command is allowed under the current mode and update
   * pointer state tracking for sticky-touch prevention.
   */
  admit(command: ScreenControlCommand): InputGateDecision {
    if (this._mode !== "takeover") {
      return {
        allowed: false,
        code: "CONTROL_MODE_VIEW_ONLY",
        message: "当前处于「仅查看」模式，已拦截操控指令。请先切换至「接管操作」模式。",
      };
    }

    if (command.type === "touch-down" || command.type === "touch-move") {
      this.activePointers.set(command.pointerId, {
        pointerId: command.pointerId,
        x: command.x,
        y: command.y,
        width: command.width,
        height: command.height,
      });
    } else if (command.type === "touch-up") {
      this.activePointers.delete(command.pointerId);
    }

    return { allowed: true };
  }

  /** Clear tracked pointers when the screen transport itself disconnects. */
  resetPointers(): void {
    this.activePointers.clear();
  }
}
