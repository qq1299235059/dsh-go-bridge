import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

const DEFAULT_RELAY_SCRIPT = "/opt/dsh-app/phone/relay.cjs";
const DEFAULT_BRIDGE_CONFIG = "/var/lib/dsh-app/phone/bridge.json";

function defaultResolveHostPath(p) {
  try {
    const direct = globalThis[Symbol.for("dsh.go.direct")];
    if (direct && typeof direct.toHost === "function") {
      return direct.toHost(p);
    }
  } catch {
    // Fall back to original path when not inside Android dsh-Go sandbox.
  }
  return p;
}

/**
 * Send JSON-RPC 2.0 requests to dsh-Go's native Android phone control relay (`relay.cjs`).
 * Used to proactively dismiss the native Android control floating overlay (`悬浮条`)
 * when PC-driven `mcp__phone__*` tool invocations complete.
 */
async function sendRelayJsonRpcBatch({ relayScriptPath, bridgeConfigPath, requests, timeoutMs = 2500 }) {
  if (!relayScriptPath || !bridgeConfigPath) return { sent: false, reason: "paths_missing" };
  if (!existsSync(relayScriptPath) || !existsSync(bridgeConfigPath)) {
    return { sent: false, reason: "relay_not_found" };
  }

  return new Promise((resolve) => {
    let settled = false;
    let child = null;
    const pendingIds = new Set(requests.map((r) => r.id));
    let stdoutBuf = "";

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (child && !child.killed) {
        try {
          child.stdin?.end();
        } catch {
          // Ignore.
        }
        try {
          child.kill("SIGTERM");
        } catch {
          // Ignore.
        }
      }
      resolve(result);
    };

    const timer = setTimeout(() => {
      finish({ sent: true, timedOut: true, remaining: pendingIds.size });
    }, timeoutMs);
    timer.unref?.();

    try {
      child = spawn(process.execPath, [relayScriptPath, bridgeConfigPath], {
        stdio: ["pipe", "pipe", "ignore"],
        windowsHide: true,
      });
    } catch (err) {
      finish({ sent: false, reason: err instanceof Error ? err.message : String(err) });
      return;
    }

    child.on("error", (err) => {
      finish({ sent: false, reason: err instanceof Error ? err.message : String(err) });
    });

    child.on("exit", () => {
      finish({ sent: true, remaining: pendingIds.size });
    });

    child.stdout?.on("data", (chunk) => {
      stdoutBuf += chunk.toString("utf8");
      let nl = stdoutBuf.indexOf("\n");
      while (nl !== -1) {
        const line = stdoutBuf.slice(0, nl).trim();
        stdoutBuf = stdoutBuf.slice(nl + 1);
        if (line) {
          try {
            const msg = JSON.parse(line);
            if (msg && msg.id !== undefined) {
              pendingIds.delete(msg.id);
              if (pendingIds.size === 0) {
                finish({ sent: true, remaining: 0 });
                return;
              }
            }
          } catch {
            // Ignore non-JSON lines.
          }
        }
        nl = stdoutBuf.indexOf("\n");
      }
    });

    try {
      for (const req of requests) {
        child.stdin?.write(`${JSON.stringify(req)}\n`);
      }
    } catch (err) {
      finish({ sent: false, reason: err instanceof Error ? err.message : String(err) });
    }
  });
}

/**
 * Manages the lifecycle of PC-initiated `mcp__phone__*` tool runs on Android `dsh-Go`:
 * 1. Supplies a consistent `phoneCaller = { sessionId, runId, runLifecycle: 1 }` across all
 *    steps of a multi-step PC turn so `mcp__phone__diagnostics` and native phone control hooks
 *    work properly without burning through `dsh-Go`'s per-engine lifecycle slot limit.
 * 2. Proactively closes `dsh-Go`'s native floating control overlay (`悬浮条`) ONLY when the
 *    entire PC turn ends (via explicit `endRun()` from PC `turn/end` / `agent/status: idle` /
 *    `dshgo_end_phone_control` / disconnect), NEVER via a short mid-turn timer between LLM steps.
 * 3. Sends `completion: "other"` by default (instead of `"completed"`), which instructs `dsh-Go`
 *    (`McpServer` -> `PhoneTasks`) to close the floating overlay and seal the task cleanly
 *    WITHOUT triggering `returnToApp` (bringing `dsh-Go` to the foreground over the target app).
 */
export class PhoneRunController {
  constructor(ctx, options = {}) {
    this.ctx = ctx;
    // Disabled by default (0): PC drives `endRun()` on real turn completion so slow LLM thinking
    // between multi-step phone calls NEVER prematurely terminates the active screen session.
    this.idleEndMs = typeof options.idleEndMs === "number" && options.idleEndMs >= 0 ? options.idleEndMs : 0;
    this.resolveHostPath = typeof options.resolveHostPath === "function" ? options.resolveHostPath : defaultResolveHostPath;
    this.relayScriptPath = options.relayScriptPath || DEFAULT_RELAY_SCRIPT;
    this.bridgeConfigPath = options.bridgeConfigPath || DEFAULT_BRIDGE_CONFIG;
    this.relayDispatcher = typeof options.relayDispatcher === "function" ? options.relayDispatcher : null;

    this.activeRun = null;
    this.inFlight = 0;
    this.idleTimer = null;
    this.disposed = false;
  }

  getActiveRun() {
    return this.activeRun ? { ...this.activeRun } : null;
  }

  beginCall(toolName, options = {}) {
    if (!toolName || !toolName.startsWith("mcp__phone__")) {
      return null;
    }

    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }

    const reqSessionId =
      typeof options.sessionId === "string" && options.sessionId.trim() ? options.sessionId.trim() : null;
    const reqRunId = typeof options.runId === "string" && options.runId.trim() ? options.runId.trim() : null;

    if (!this.activeRun) {
      this.activeRun = {
        sessionId: reqSessionId || `dshgo_bridge_${randomUUID().slice(0, 8)}`,
        runId: reqRunId || `run_${randomUUID().slice(0, 8)}`,
        runLifecycle: 1,
      };
    } else if ((reqSessionId && reqSessionId !== this.activeRun.sessionId) || (reqRunId && reqRunId !== this.activeRun.runId)) {
      this.activeRun = {
        sessionId: reqSessionId || this.activeRun.sessionId,
        runId: reqRunId || `run_${randomUUID().slice(0, 8)}`,
        runLifecycle: 1,
      };
    }

    this.inFlight += 1;
    return { ...this.activeRun };
  }

  finishCall(toolName) {
    if (!toolName || !toolName.startsWith("mcp__phone__")) return;
    this.inFlight = Math.max(0, this.inFlight - 1);
    if (this.inFlight === 0 && this.activeRun && !this.disposed && this.idleEndMs > 0) {
      if (this.idleTimer) clearTimeout(this.idleTimer);
      this.idleTimer = setTimeout(() => {
        this.idleTimer = null;
        if (this.inFlight === 0 && this.activeRun) {
          void this.endRun({ completion: "other" });
        }
      }, this.idleEndMs);
      this.idleTimer.unref?.();
    }
  }

  async endRun(options = {}) {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }

    // Use `"other"` by default so dsh-Go closes its floating control overlay WITHOUT invoking
    // `returnToApp` (which would yank dsh-Go to foreground over the target app).
    // Only pass `"completed"` when the caller explicitly opts into `returnToApp: true`.
    const requestedCompletion =
      typeof options.completion === "string" && options.completion.trim() ? options.completion.trim() : "other";
    const completion =
      requestedCompletion === "completed" && options.returnToApp !== true ? "other" : requestedCompletion;

    const target = this.activeRun
      ? { ...this.activeRun }
      : typeof options.sessionId === "string" && options.sessionId.trim()
        ? {
            sessionId: options.sessionId.trim(),
            runId:
              typeof options.runId === "string" && options.runId.trim()
                ? options.runId.trim()
                : `run_${randomUUID().slice(0, 8)}`,
            runLifecycle: 1,
          }
        : null;

    if (!target) {
      return { ended: false, reason: "no_active_run" };
    }

    this.activeRun = null;

    const via = [];

    // 1. Emit Cordis event inside dsh-Go host (handles in-process listeners)
    const eventPayload = {
      sessionId: target.sessionId,
      runId: target.runId,
      runLifecycle: target.runLifecycle,
      completion,
    };
    try {
      if (typeof this.ctx?.emit === "function") {
        this.ctx.emit("dsh-go/phone-run-end", eventPayload);
        via.push("ctx.emit");
      }
      if (this.ctx?.root && this.ctx.root !== this.ctx && typeof this.ctx.root.emit === "function") {
        this.ctx.root.emit("dsh-go/phone-run-end", eventPayload);
        via.push("ctx.root.emit");
      }
    } catch {
      // Ignore host emitter failures.
    }

    // 2. Dispatch JSON-RPC 2.0 directly to dsh-Go's native Android control relay (`relay.cjs`)
    const requests = [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "dsh-go/phone-run-end",
        params: {
          sessionId: target.sessionId,
          runId: target.runId,
          runLifecycle: target.runLifecycle,
          completion,
        },
      },
      {
        jsonrpc: "2.0",
        id: 2,
        method: "dsh-go/phone-skills",
        params: {
          op: "finish",
          sessionId: target.sessionId,
          runId: target.runId,
          runLifecycle: target.runLifecycle,
          completion,
          draft: false,
          observationComplete: false,
        },
      },
    ];

    try {
      if (this.relayDispatcher) {
        await this.relayDispatcher(requests, target);
        via.push("relay-custom");
      } else {
        const relayScriptPath = this.resolveHostPath(this.relayScriptPath);
        const bridgeConfigPath = this.resolveHostPath(this.bridgeConfigPath);
        const relayRes = await sendRelayJsonRpcBatch({
          relayScriptPath,
          bridgeConfigPath,
          requests,
        });
        if (relayRes.sent) {
          via.push("relay-rpc");
        }
      }
    } catch {
      // Best-effort native overlay dismissal.
    }

    return {
      ended: true,
      sessionId: target.sessionId,
      runId: target.runId,
      completion,
      via,
    };
  }

  dispose() {
    this.disposed = true;
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.activeRun) {
      void this.endRun({ completion: "disposed" });
    }
  }
}
