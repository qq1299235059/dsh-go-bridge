// src/host/preset-mirror.ts
import { randomUUID as randomUUID2 } from "node:crypto";

// src/host/reliable-tool-bus.ts
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// ../bridge-core/dist/connection/adb-port-probe.js
var ADB_CNXN_PAYLOAD = Buffer.from("host::features=shell_v2,stls\0", "ascii");
var ADB_CNXN_PACKET = (() => {
  let csum = 0;
  for (const b of ADB_CNXN_PAYLOAD)
    csum = csum + b >>> 0;
  const hdr = Buffer.alloc(24);
  hdr.write("CNXN", 0, "ascii");
  hdr.writeUInt32LE(16777217, 4);
  hdr.writeUInt32LE(1024 * 1024, 8);
  hdr.writeUInt32LE(ADB_CNXN_PAYLOAD.length, 12);
  hdr.writeUInt32LE(csum, 16);
  hdr.writeUInt32LE((1314410051 ^ 4294967295) >>> 0, 20);
  return Buffer.concat([hdr, ADB_CNXN_PAYLOAD]);
})();

// ../bridge-core/dist/connection/adb-manager.js
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Adb, AdbServerClient } from "@yume-chan/adb";
import { MaybeConsumable, PushReadableStream, tryClose } from "@yume-chan/stream-extra";
var execFileAsync = promisify(execFile);

// ../bridge-core/dist/transport/bridge-client.js
import WebSocket from "ws";

// ../bridge-core/dist/screen/video-frame.js
function detectImageMimeAndSize(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  if (buf.byteLength >= 24 && buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71) {
    return {
      mimeType: "image/png",
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20)
    };
  }
  if (buf.byteLength >= 4 && buf[0] === 255 && buf[1] === 216) {
    let offset = 2;
    let width = 0;
    let height = 0;
    while (offset + 4 <= buf.byteLength) {
      if (buf[offset] !== 255) {
        offset++;
        continue;
      }
      while (offset < buf.byteLength && buf[offset] === 255)
        offset++;
      if (offset >= buf.byteLength)
        break;
      const marker = buf[offset++];
      if (marker === 216 || marker === 217 || marker === 1 || marker >= 208 && marker <= 215) {
        continue;
      }
      if (offset + 2 > buf.byteLength)
        break;
      const segLen = buf.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > buf.byteLength)
        break;
      const isSof = marker >= 192 && marker <= 195 || marker >= 197 && marker <= 199 || marker >= 201 && marker <= 203 || marker >= 205 && marker <= 207;
      if (isSof && segLen >= 7) {
        height = buf.readUInt16BE(offset + 3);
        width = buf.readUInt16BE(offset + 5);
        break;
      }
      offset += segLen;
    }
    return { mimeType: "image/jpeg", width, height };
  }
  if (buf.byteLength >= 16 && buf[0] === 82 && buf[1] === 73 && buf[2] === 70 && buf[3] === 70 && buf[8] === 87 && buf[9] === 69 && buf[10] === 66 && buf[11] === 80) {
    const chunkTag = buf.toString("ascii", 12, 16);
    if (chunkTag === "VP8X" && buf.byteLength >= 30) {
      const width = 1 + (buf[24] | buf[25] << 8 | buf[26] << 16);
      const height = 1 + (buf[27] | buf[28] << 8 | buf[29] << 16);
      return { mimeType: "image/webp", width, height };
    }
    if (chunkTag === "VP8 " && buf.byteLength >= 30 && buf[23] === 157 && buf[24] === 1 && buf[25] === 42) {
      const width = buf.readUInt16LE(26) & 16383;
      const height = buf.readUInt16LE(28) & 16383;
      return { mimeType: "image/webp", width, height };
    }
    if (chunkTag === "VP8L" && buf.byteLength >= 25 && buf[20] === 47) {
      const b0 = buf[21];
      const b1 = buf[22];
      const b2 = buf[23];
      const b3 = buf[24];
      const width = 1 + ((b1 & 63) << 8 | b0);
      const height = 1 + ((b3 & 15) << 10 | b2 << 2 | (b1 & 192) >> 6);
      return { mimeType: "image/webp", width, height };
    }
    return { mimeType: "image/webp", width: 0, height: 0 };
  }
  if (buf.byteLength >= 10 && buf[0] === 71 && buf[1] === 73 && buf[2] === 70 && buf[3] === 56) {
    return {
      mimeType: "image/gif",
      width: buf.readUInt16LE(6),
      height: buf.readUInt16LE(8)
    };
  }
  return { mimeType: null, width: 0, height: 0 };
}

// ../bridge-core/dist/screen/scrcpy-engine.js
import { AdbScrcpyClient, AdbScrcpyOptions3_3_3 } from "@yume-chan/adb-scrcpy";
import { AndroidKeyEventAction, AndroidMotionEventAction, AndroidMotionEventButton, AndroidScreenPowerMode, ScrcpyPointerId } from "@yume-chan/scrcpy";
import { ReadableStream } from "@yume-chan/stream-extra";

// ../bridge-core/dist/screen/lan-screen-engine.js
import WebSocket2 from "ws";

// src/host/reliable-tool-bus.ts
var SUPPORTED_IMAGE_MEDIA_TYPES = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
function sanitizeLosslessJson(value) {
  if (value === null || value === void 0) return null;
  const t = typeof value;
  if (t === "string" || t === "boolean") return value;
  if (t === "number") return Number.isFinite(value) ? value : null;
  if (t === "bigint") return value.toString();
  if (t === "function" || t === "symbol") return null;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Uint8Array) return Buffer.from(value).toString("base64");
  if (Array.isArray(value)) {
    return value.map(
      (item) => item === void 0 || typeof item === "function" || typeof item === "symbol" ? null : sanitizeLosslessJson(item)
    );
  }
  if (t === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === void 0 || typeof v === "function" || typeof v === "symbol") continue;
      out[k] = sanitizeLosslessJson(v);
    }
    return out;
  }
  return null;
}
function isValidImageAttachmentRef(ref) {
  if (!ref || typeof ref !== "object") return false;
  const r = ref;
  return typeof r.attachmentId === "string" && r.attachmentId.length > 0 && typeof r.mediaType === "string" && SUPPORTED_IMAGE_MEDIA_TYPES.has(r.mediaType) && typeof r.bytes === "number" && r.bytes > 0 && typeof r.width === "number" && r.width > 0 && typeof r.height === "number" && r.height > 0;
}
function extensionForMediaType(mediaType) {
  if (mediaType === "image/jpeg") return "jpg";
  if (mediaType === "image/webp") return "webp";
  if (mediaType === "image/gif") return "gif";
  return "png";
}
function saveFallbackTempImage(bytes, mediaType, label) {
  const dir = join(tmpdir(), "dsh-go-bridge-screenshots");
  mkdirSync(dir, { recursive: true });
  const safeLabel = label.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 32) || "screenshot";
  const ext = extensionForMediaType(mediaType);
  const filePath = join(dir, `${safeLabel}-${Date.now()}-${randomUUID().slice(0, 6)}.${ext}`);
  writeFileSync(filePath, bytes);
  return filePath;
}
async function persistImageToBlock(attachments, base64Data, declaredMimeType, displayName) {
  const cleanB64 = base64Data.replace(/^data:[^;]+;base64,/, "").trim();
  const buf = Buffer.from(cleanB64, "base64");
  if (buf.byteLength === 0) {
    return { type: "text", text: `\u622A\u56FE\u5185\u5BB9\u4E3A\u7A7A (${displayName})` };
  }
  const detected = detectImageMimeAndSize(buf);
  const resolvedMediaType = detected.mimeType ?? (declaredMimeType && SUPPORTED_IMAGE_MEDIA_TYPES.has(declaredMimeType) ? declaredMimeType : null);
  if (!resolvedMediaType || !SUPPORTED_IMAGE_MEDIA_TYPES.has(resolvedMediaType)) {
    const filePath = saveFallbackTempImage(buf, declaredMimeType ?? null, displayName);
    return {
      type: "text",
      text: `\u622A\u56FE\u5DF2\u4FDD\u5B58\u81F3 ${filePath}\uFF08\u4E0D\u652F\u6301\u7684\u56FE\u7247\u683C\u5F0F\uFF1A${declaredMimeType || "unknown"}\uFF0C\u672A\u5199\u5165\u9644\u4EF6\u670D\u52A1\uFF09`
    };
  }
  const saveFn = attachments?.saveImage?.bind(attachments) ?? attachments?.putImage?.bind(attachments) ?? attachments?.storeImage?.bind(attachments) ?? attachments?.put?.bind(attachments);
  if (!saveFn) {
    const filePath = saveFallbackTempImage(buf, resolvedMediaType, displayName);
    return {
      type: "text",
      text: `\u622A\u56FE\u5DF2\u4FDD\u5B58\u81F3 ${filePath}\uFF08\u5F53\u524D\u5BBF\u4E3B\u672A\u6302\u8F7D\u9644\u4EF6\u670D\u52A1\uFF09`
    };
  }
  try {
    const uint8 = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    const ref = await saveFn({
      data: uint8,
      mediaType: resolvedMediaType,
      name: `${displayName}.${extensionForMediaType(resolvedMediaType)}`
    });
    if (!isValidImageAttachmentRef(ref)) {
      const filePath = saveFallbackTempImage(buf, resolvedMediaType, displayName);
      return {
        type: "text",
        text: `\u622A\u56FE\u5DF2\u4FDD\u5B58\u81F3 ${filePath}\uFF08\u9644\u4EF6\u670D\u52A1\u8FD4\u56DE\u4E86\u65E0\u6548\u5F15\u7528\uFF0C\u5DF2\u964D\u7EA7\u4E3A\u6587\u4EF6\u8DEF\u5F84\uFF09`
      };
    }
    return {
      type: "image",
      attachment: ref
    };
  } catch (err) {
    const filePath = saveFallbackTempImage(buf, resolvedMediaType, displayName);
    const detail = err instanceof Error ? err.message : String(err);
    return {
      type: "text",
      text: `\u622A\u56FE\u5DF2\u4FDD\u5B58\u81F3 ${filePath}\uFF08\u9644\u4EF6\u5165\u5E93\u5931\u8D25\uFF1A${detail}\uFF09`
    };
  }
}

// src/host/preset-mirror.ts
var name = "dsh-go-preset-mirror";
function isRealUserMessage(msg) {
  if (!msg || typeof msg !== "object") return false;
  if (msg.role !== "user") return false;
  const src = msg.source;
  return src?.kind !== "runtime-context";
}
async function convertPcBlocksToMirrorBlocks(messages, attachments) {
  const out = [];
  for (const msg of messages) {
    const content = msg.content;
    if (typeof content === "string") {
      if (content) out.push({ type: "text", text: content });
      continue;
    }
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (!block || typeof block !== "object") continue;
      const b = block;
      if (b.type === "text" && typeof b.text === "string" && b.text.length > 0) {
        out.push({ type: "text", text: b.text });
        continue;
      }
      if (b.type === "image") {
        if (b.attachment && typeof b.attachment === "object" && attachments?.readImage) {
          try {
            const att = b.attachment;
            const loaded = await attachments.readImage(att);
            const rawData = loaded && typeof loaded === "object" && "data" in loaded && loaded.data ? loaded.data : loaded;
            if (rawData && rawData.byteLength > 0) {
              const buf = Buffer.from(rawData.buffer, rawData.byteOffset, rawData.byteLength);
              const mediaType = loaded && typeof loaded === "object" && "mediaType" in loaded && typeof loaded.mediaType === "string" ? loaded.mediaType : typeof att.mediaType === "string" ? att.mediaType : "image/png";
              out.push({
                type: "image",
                mediaType,
                base64: buf.toString("base64"),
                ...typeof att.name === "string" ? { name: att.name } : {}
              });
              continue;
            }
          } catch {
          }
        }
        if (typeof b.data === "string" && b.data.length > 0) {
          out.push({
            type: "image",
            mediaType: typeof b.mediaType === "string" ? b.mediaType : typeof b.mimeType === "string" ? b.mimeType : "image/png",
            base64: b.data
          });
        }
      }
    }
  }
  if (out.length === 0) {
    out.push({ type: "text", text: "" });
  }
  return out;
}
function mountMirrorPresetForController(ctx, controller) {
  const disposers = [];
  let attemptCounter = 0;
  const getAttachments = () => ctx.get?.("attachments");
  if (typeof ctx.on === "function") {
    const disposePreStep = ctx.on(
      "agent/pre-step",
      async (rawPayload, rawNext) => {
        const payload = rawPayload && typeof rawPayload === "object" ? rawPayload : {};
        const next = typeof rawNext === "function" ? rawNext : void 0;
        const agent = payload.agent;
        if (!agent?.session || typeof agent.session.append !== "function") {
          return next ? next() : { kind: "enter", messages: [] };
        }
        const rawMessages = Array.isArray(payload.messages) ? payload.messages : [];
        const userMessages = rawMessages.filter(isRealUserMessage);
        if (userMessages.length === 0) {
          return next ? next() : { kind: "enter", messages: [] };
        }
        const signal = payload.signal;
        const turn = typeof payload.turn === "number" ? payload.turn : 1;
        const baseStep = typeof payload.step === "number" ? payload.step : 1;
        const pcSessionId = agent.session.id;
        const existingBinding = controller.getMirrorBinding(pcSessionId);
        const targetDeviceId = (existingBinding?.deviceId ? controller.resolveDeviceId(existingBinding.deviceId) : null) || controller.getActiveDeviceId();
        if (!targetDeviceId) {
          throw new Error("\u5F53\u524D\u6CA1\u6709\u5DF2\u8FDE\u63A5\u7684\u624B\u673A\uFF0C\u8BF7\u5148\u5728\u53F3\u4FA7\u300C\u624B\u673A\u5C4F\u5E55\u300D\u9762\u677F\u914D\u5BF9\u5E76\u8FDE\u63A5\u81F3\u5C11\u4E00\u53F0 Android \u624B\u673A");
        }
        controller.setMirrorBinding(pcSessionId, {
          deviceId: targetDeviceId,
          ...existingBinding?.phoneSessionId ? { phoneSessionId: existingBinding.phoneSessionId } : {}
        });
        for (const msg of userMessages) {
          agent.session.append("user/message", msg, { surfaceOp: "append" });
        }
        const attachments = getAttachments();
        const mirrorContent = await convertPcBlocksToMirrorBlocks(userMessages, attachments);
        let localStep = Math.max(1, baseStep) - 1;
        let stepOpen = false;
        let currentPhoneSessionId = existingBinding?.phoneSessionId || "";
        const callSeqByCallId = /* @__PURE__ */ new Map();
        const attemptMap = /* @__PURE__ */ new Map();
        const mapFrame = (rawFrame) => {
          const remoteId = typeof rawFrame.attemptId === "string" ? rawFrame.attemptId : "default";
          let mapped = attemptMap.get(remoteId);
          if (!mapped) {
            attemptCounter += 1;
            mapped = {
              localAttemptId: `${pcSessionId}:mirror-${attemptCounter}`,
              revision: 0,
              ended: false
            };
            attemptMap.set(remoteId, mapped);
          }
          mapped.revision += 1;
          if (rawFrame.type === "end") mapped.ended = true;
          return {
            ...rawFrame,
            attemptId: mapped.localAttemptId,
            revision: mapped.revision,
            turn,
            step: Math.max(1, localStep)
          };
        };
        const openStepIfNeeded = (explicitStep) => {
          if (stepOpen) return;
          localStep = typeof explicitStep === "number" && explicitStep > localStep ? explicitStep : localStep + 1;
          agent.session.append("step/start", { turn, step: localStep });
          stepOpen = true;
        };
        const closeStepIfOpen = () => {
          if (!stepOpen) return;
          agent.session.append("step/end", { turn, step: localStep });
          stepOpen = false;
        };
        try {
          for await (const ev of controller.streamPhoneMirrorTurn(targetDeviceId, {
            pcSessionId,
            phoneSessionId: existingBinding?.phoneSessionId,
            content: mirrorContent,
            source: "mirror-preset",
            signal
          })) {
            signal?.throwIfAborted();
            if (ev.type === "session") {
              currentPhoneSessionId = ev.phoneSessionId;
              controller.setMirrorBinding(pcSessionId, {
                deviceId: targetDeviceId,
                phoneSessionId: ev.phoneSessionId
              });
              continue;
            }
            if (ev.type === "step-start") {
              closeStepIfOpen();
              openStepIfNeeded(baseStep + Math.max(0, (ev.step || 1) - 1));
              continue;
            }
            if (ev.type === "assistant-stream") {
              openStepIfNeeded();
              agent.dispatch?.emit?.("agent/assistant-stream", { frame: mapFrame(ev.frame) });
              continue;
            }
            if (ev.type === "assistant-message") {
              openStepIfNeeded();
              const rawMsg = ev.message && typeof ev.message === "object" ? ev.message : {};
              const contentBlocks = Array.isArray(rawMsg.content) ? rawMsg.content : [];
              const source = rawMsg.source && typeof rawMsg.source === "object" ? { ...rawMsg.source, kind: "model" } : { kind: "model", provider: "dsh-go-mirror", model: "phone-native" };
              const message = sanitizeLosslessJson({
                ...rawMsg,
                id: typeof rawMsg.id === "string" && rawMsg.id ? rawMsg.id : randomUUID2(),
                role: "assistant",
                content: contentBlocks,
                source
              });
              agent.session.append(
                "assistant/message",
                sanitizeLosslessJson({
                  turn,
                  step: localStep,
                  message,
                  ...ev.usage !== void 0 ? { usage: ev.usage } : {},
                  ...ev.stream !== void 0 ? { stream: ev.stream } : {},
                  ...ev.interrupted ? { interrupted: true } : {}
                }),
                { surfaceOp: "append" }
              );
              continue;
            }
            if (ev.type === "tool-call") {
              openStepIfNeeded();
              const appended = agent.session.append("tool/call", {
                turn,
                step: localStep,
                callId: ev.callId,
                name: ev.name,
                arguments: ev.arguments
              });
              callSeqByCallId.set(ev.callId, appended?.seq);
              continue;
            }
            if (ev.type === "tool-result") {
              openStepIfNeeded();
              const pcBlocks = [];
              let imgIdx = 0;
              for (const b of ev.content || []) {
                if (b.type === "image" && b.base64) {
                  imgIdx += 1;
                  const persisted = await persistImageToBlock(
                    attachments,
                    b.base64,
                    b.mediaType,
                    `mirror-${ev.callId || "tool"}-${imgIdx}`
                  );
                  pcBlocks.push(persisted);
                } else if (b.type === "text") {
                  pcBlocks.push({ type: "text", text: b.text });
                }
              }
              const sourceSeq = callSeqByCallId.get(ev.callId);
              agent.session.append(
                "tool/result",
                sanitizeLosslessJson({
                  turn,
                  step: localStep,
                  message: {
                    id: randomUUID2(),
                    role: "tool",
                    source: { kind: "tool", callId: ev.callId },
                    toolCallId: ev.callId,
                    content: pcBlocks.length > 0 ? pcBlocks : [{ type: "text", text: "" }],
                    isError: Boolean(ev.isError)
                  },
                  ...ev.error ? { error: ev.error } : {},
                  ...ev.meta !== void 0 ? { meta: ev.meta } : {}
                }),
                {
                  surfaceOp: "append",
                  ...sourceSeq !== void 0 ? { sourceEventSeqs: [sourceSeq] } : {}
                }
              );
              continue;
            }
            if (ev.type === "step-end") {
              closeStepIfOpen();
              continue;
            }
            if (ev.type === "error") {
              throw new Error(ev.message || "\u624B\u673A\u7AEF\u4F1A\u8BDD\u6267\u884C\u5931\u8D25");
            }
            if (ev.type === "turn-end") {
              closeStepIfOpen();
              const reasonKind = ev.reason?.kind;
              if (reasonKind === "error") {
                const failure = ev.reason.error;
                throw new Error(failure?.message || "\u624B\u673A\u7AEF\u4F1A\u8BDD\u6267\u884C\u51FA\u9519");
              }
              break;
            }
          }
        } catch (err) {
          closeStepIfOpen();
          for (const mapped of attemptMap.values()) {
            if (!mapped.ended) {
              mapped.revision += 1;
              agent.dispatch?.emit?.("agent/assistant-stream", {
                frame: {
                  type: "end",
                  attemptId: mapped.localAttemptId,
                  revision: mapped.revision,
                  index: 0,
                  outcome: { kind: "abandoned" }
                }
              });
            }
          }
          if (signal?.aborted && currentPhoneSessionId) {
            void controller.abortPhoneMirrorTurn(targetDeviceId, currentPhoneSessionId);
          }
          throw err;
        }
        closeStepIfOpen();
        return { kind: "enter", messages: [] };
      },
      { prepend: true }
    );
    if (typeof disposePreStep === "function") {
      disposers.push(disposePreStep);
    }
  }
  let disposePromptSection = null;
  const registerPromptSection = (sp) => {
    if (!sp || typeof sp.section !== "function") return;
    if (disposePromptSection) {
      try {
        disposePromptSection();
      } catch {
      }
      disposePromptSection = null;
    }
    const disposeSec = sp.section({
      name: "plugin:dsh-go-mirror",
      order: 10150,
      text: () => {
        const devs = controller.getConnectedDevices().filter((d) => d.state === "ready");
        const active = devs.find((d) => d.deviceId === controller.getActiveDeviceId()) ?? devs[0];
        return active ? `[DSH Go \xB7 \u624B\u673A\u76F4\u8FDE\u6A21\u5F0F] \u5F53\u524D\u4F1A\u8BDD\u5DF2\u76F4\u63A5\u955C\u50CF\u81F3\u624B\u673A\u300C${active.deviceName}\u300D(${active.deviceSlug}) \u7684\u539F\u751F dsh-Go \u4F1A\u8BDD\u6267\u884C\u3002` : "[DSH Go \xB7 \u624B\u673A\u76F4\u8FDE\u6A21\u5F0F] \u5F53\u524D\u5C1A\u672A\u8FDE\u63A5\u5C31\u7EEA\u7684\u624B\u673A\uFF0C\u53D1\u9001\u6D88\u606F\u524D\u8BF7\u5148\u5728\u53F3\u4FA7\u9762\u677F\u8FDE\u63A5\u624B\u673A\u3002";
      },
      interpolate: false
    });
    disposePromptSection = disposeSec;
  };
  if (typeof ctx.inject === "function") {
    ctx.inject(["systemPrompt"], (scoped) => {
      registerPromptSection(scoped.systemPrompt);
    });
  } else {
    registerPromptSection(ctx.get?.("systemPrompt"));
  }
  const dispose = () => {
    if (disposePromptSection) {
      try {
        disposePromptSection();
      } catch {
      }
      disposePromptSection = null;
    }
    for (const d of disposers) {
      try {
        d();
      } catch {
      }
    }
    disposers.length = 0;
  };
  ctx.effect?.(() => dispose, "dsh-go-preset-mirror: scoped");
  return { dispose };
}
function apply(ctx) {
  let activeDispose = null;
  let mounted = false;
  const mountWith = (scopedCtx, controller) => {
    if (activeDispose) {
      activeDispose();
      activeDispose = null;
    }
    mounted = true;
    const handle = mountMirrorPresetForController(scopedCtx, controller);
    activeDispose = handle.dispose;
  };
  const existing = ctx.get?.("dshGoBridge");
  if (typeof ctx.inject === "function") {
    ctx.inject(["dshGoBridge"], (scoped) => {
      const scopedGet = typeof scoped.get === "function" ? scoped.get : void 0;
      const ctrl = scoped.dshGoBridge ?? scopedGet?.("dshGoBridge") ?? ctx.get?.("dshGoBridge");
      if (ctrl) mountWith(scoped, ctrl);
    });
  } else if (!mounted && existing) {
    mountWith(ctx, existing);
  }
  ctx.effect?.(() => () => {
    if (activeDispose) {
      activeDispose();
      activeDispose = null;
    }
  }, "dsh-go-preset-mirror: root");
}
var preset_mirror_default = { name, apply };
export {
  apply,
  preset_mirror_default as default,
  mountMirrorPresetForController,
  name
};
