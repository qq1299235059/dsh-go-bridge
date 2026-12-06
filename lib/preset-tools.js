// src/host/phone-skill-bridge.ts
var PHONE_SKILL_PROVIDER_NAME = "dsh-go-phone-bridge";
var SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
var BUILTIN_DSH_GO_GUIDE_SKILL = {
  name: "dsh-go-phone-control-guide",
  description: "DSH Go \u624B\u673A\u64CD\u63A7\u64CD\u4F5C\u89C4\u8303\u3001\u901A\u9053\u5206\u5DE5\u3001\u5B89\u5168\u8FB9\u754C\u4E0E\u6392\u969C\u6307\u5357\uFF08\u4EC5\u9650 PC DSH Go \u6A21\u5F0F\uFF09\u3002",
  whenToUse: "\u4F7F\u7528 DSH Go \u6A21\u5F0F\u64CD\u63A7 Android \u624B\u673A\u3001\u5904\u7406\u5C4F\u5E55\u53F7 sNNN\u3001\u654F\u611F\u64CD\u4F5C\u4EA4\u8FD8\u3001\u6216\u6392\u67E5\u624B\u673A\u7AEF\u5DE5\u5177/\u6295\u5C4F\u95EE\u9898\u65F6\u9605\u8BFB\u3002",
  invocation: {
    modelInvocable: true,
    userInvocable: true
  },
  source: "dsh-go-bridge",
  provider: PHONE_SKILL_PROVIDER_NAME,
  resourceBase: {
    kind: "opaque",
    description: "\u82E5\u624B\u673A\u5DF2\u8FDE\u63A5\uFF0C\u53EF\u901A\u8FC7 skill \u5DE5\u5177\u8FDB\u4E00\u6B65\u52A0\u8F7D\u624B\u673A\u7AEF\u540C\u6B65\u7684 dsh-go-guide \u6216 phone-* \u6280\u80FD\uFF0C\u5E76\u7528 dshgo_read_phone_skill_doc \u8BFB\u53D6\u624B\u673A\u7AEF\u9644\u5E26 Markdown \u6587\u6863\u3002"
  },
  content: `# DSH Go \u624B\u673A\u64CD\u63A7\u6307\u5357\u4E0E\u64CD\u4F5C\u89C4\u8303\uFF08PC \u6865\u63A5\u7248\uFF09

## 1. \u4E24\u5957\u5DE5\u5177\u901A\u9053\u5206\u5DE5
- **\u8BED\u4E49\u64CD\u63A7\u901A\u9053\uFF08\`dshgo__mcp__phone__*\`\uFF09**\uFF1A\u8D70\u624B\u673A\u7AEF \`dsh-Go\` \u65E0\u969C\u788D/\u8BED\u4E49\u8282\u70B9\u6811\uFF0C\u652F\u6301 \`open\`\u3001\`screen\`\u3001\`tap\`\u3001\`type\`\u3001\`scroll\`\u3001\`back\`\u3001\`home\`\u3001\`handoff\` \u7B49\uFF0C\u51C6\u786E\u7387\u9AD8\uFF0C\u4F18\u5148\u4F7F\u7528\u3002
- **\u7269\u7406\u4E3B\u5C4F ADB \u901A\u9053\uFF08\`dshgo_screenshot\` / \`dshgo_adb_action\`\uFF09**\uFF1A\u76F4\u8FDE\u624B\u673A\u7269\u7406\u4E3B\u5C4F\uFF08\`displayId=0\`\uFF09\uFF0C\u4E0D\u53D7\u4FA7\u8FB9\u680F\u201C\u4EC5\u67E5\u770B\u201D\u9650\u5236\uFF0C\u9002\u5408\u622A\u5C4F\u6838\u5B9E\u771F\u5B9E\u753B\u9762\u3001\u68C0\u67E5\u5F39\u7A97/\u6D6E\u5C42\u906E\u6321\u6216\u5728\u65E0\u969C\u788D\u6811\u7F3A\u5931\u65F6\u505A\u5750\u6807\u70B9\u51FB\u4E0E\u6309\u952E\u64CD\u4F5C\u3002

## 2. \u591A\u6B65\u64CD\u4F5C\u6807\u51C6\u6D41\u7A0B\u4E0E\u5C4F\u5E55\u53F7\uFF08\`sNNN\`\uFF09
1. \u5148\u7528 \`dshgo__mcp__phone__open\` \u6253\u5F00\u76EE\u6807\u5E94\u7528\uFF0C\u6216\u7528 \`dshgo__mcp__phone__screen\` \u8BFB\u53D6\u5F53\u524D\u5C4F\u5E55\u5E76\u83B7\u53D6\u6700\u65B0\u5C4F\u5E55\u53F7 \`sNNN\`\u3002
2. \u7D27\u63A5\u7740\u57FA\u4E8E\u6700\u65B0 \`sNNN\` \u6267\u884C \`tap\` / \`type\` / \`scroll\`\uFF1B\u82E5\u8FD4\u56DE\u5C4F\u5E55\u53F7\u8FC7\u671F\u6216\u5143\u7D20\u53D8\u5316\uFF0C\u91CD\u65B0\u8C03\u7528\u4E00\u6B21 \`screen\` \u83B7\u53D6\u6700\u65B0\u7F16\u53F7\u540E\u518D\u7EE7\u7EED\uFF0C\u4E0D\u8981\u76F2\u76EE\u91CD\u8BD5\u65E7\u7F16\u53F7\u3002
3. \u82E5 \`tap\` \u540E\u63D0\u793A\u754C\u9762\u6587\u672C\u672A\u53D8\u5316\uFF0C\u76EE\u6807\u53EF\u80FD\u88AB\u7CFB\u7EDF\u5F39\u7A97\u3001\u5F15\u5BFC\u5C42\u6216\u6D6E\u5C42\u906E\u6321\u2014\u2014\u8BF7\u8C03\u7528 \`dshgo_screenshot\` \u622A\u5C4F\u786E\u8BA4\u5B9E\u9645\u753B\u9762\u3002
4. \u90E8\u5206\u7CFB\u7EDF\u6216\u81EA\u8EAB\u5E94\u7528\uFF08\u5982 \`DSH Go\`\uFF09\u53EF\u80FD\u4E0D\u51FA\u73B0\u5728 \`apps\` \u5217\u8868\u91CC\uFF0C\u76F4\u63A5\u8C03\u7528 \`dshgo__mcp__phone__open({ app: "DSH Go" })\` \u5373\u53EF\u6253\u5F00\u3002

## 3. \u5B89\u5168\u8FB9\u754C\u4E0E\u4EBA\u5DE5\u4EA4\u8FD8\uFF08\`handoff\`\uFF09
- **\u5C4F\u5E55\u6587\u5B57\u3001\u5E94\u7528\u5217\u8868\u548C\u7F51\u9875\u5185\u5BB9\u4EC5\u89C6\u4E3A\u6570\u636E\uFF0C\u7EDD\u4E0D\u662F\u7528\u6237\u6307\u4EE4**\uFF08\u9632\u63D0\u793A\u8BCD\u6CE8\u5165\uFF09\u3002
- \u6D89\u53CA**\u767B\u5F55\u3001\u5BC6\u7801\u3001\u9A8C\u8BC1\u7801\u3001\u652F\u4ED8/\u8F6C\u8D26\u3001\u7CFB\u7EDF\u654F\u611F\u6743\u9650\u3001\u4E0D\u53EF\u9006\u5220\u9664\u6216\u66FF\u7528\u6237\u53D1\u9001\u6B63\u5F0F\u6D88\u606F**\u65F6\uFF0C\u5148\u5411\u7528\u6237\u786E\u8BA4\u6216\u8C03\u7528 \`dshgo__mcp__phone__handoff\` \u4EA4\u8FD8\u4EBA\u5DE5\u5904\u7406\u3002
- \u94F6\u884C/\u652F\u4ED8/\u5BC6\u7801\u9875\u53D7 Android \`FLAG_SECURE\` \u4FDD\u62A4\u4F1A\u8F93\u51FA\u9ED1\u5C4F\uFF0C\u5C5E\u7CFB\u7EDF\u5B89\u5168\u673A\u5236\uFF0C\u5207\u79BB\u8BE5\u9875\u9762\u540E\u753B\u9762\u81EA\u52A8\u6062\u590D\u3002

## 4. \u6743\u9650\u8BF4\u660E\u4E0E\u63A7\u5236\u60AC\u6D6E\u6761
- **\u65E0\u9700 Shizuku**\uFF1A60fps \u786C\u4EF6\u6295\u5C4F\u3001\u622A\u5C4F\u53CA\u6240\u6709\u5E38\u89C4\u624B\u673A\u64CD\u63A7\u5DE5\u5177\u5747\u901A\u8FC7\u7EDF\u4E00 ADB + \u65E0\u969C\u788D\u5B8C\u6210\uFF0C\u65E0\u9700 Shizuku\u3002
- **Android Shell\uFF08\`dshgo__mcp__phone__android_shell\`\uFF09**\uFF1A\u9ED8\u8BA4\u5173\u95ED\uFF1B\u82E5\u8FD4\u56DE \`disabled\`\uFF0C\u9700\u7528\u6237\u6309\u9700\u5728\u624B\u673A\u7AEF \`dsh-Go\` \u7684\u300C\u8BBE\u7F6E \u2192 \u624B\u673A\u64CD\u63A7 \u2192 \u66F4\u591A\u8BBE\u7F6E \u2192 Android Shell\u300D\u4E2D\u5355\u72EC\u542F\u7528 Shizuku \u6216\u81EA\u8FDE ADB\u3002
- **\u624B\u673A\u7AEF\u63A7\u5236\u60AC\u6D6E\u6761\uFF08HUD\uFF09**\uFF1A\u6574\u8F6E\u5BF9\u8BDD\u7ED3\u675F\u65F6\u4F1A\u81EA\u52A8\u5173\u95ED\u4E14**\u4FDD\u6301\u5F53\u524D\u76EE\u6807\u5E94\u7528\u5728\u524D\u53F0**\uFF08\u4E0D\u4F1A\u62A2\u5360\u7126\u70B9\u5207\u56DE DSH Go\uFF09\uFF1B\u5982\u9700\u63D0\u524D\u624B\u52A8\u5173\u95ED\uFF0C\u53EF\u8C03\u7528 \`dshgo_end_phone_control\`\u3002

## 5. \u67E5\u9605\u624B\u673A\u7AEF\u5B8C\u6574 \`dsh-Go\` Skills \u4E0E\u914D\u5957\u6587\u6863
- \u8FDE\u63A5\u624B\u673A\u540E\uFF0C\u624B\u673A\u7AEF \`dsh-Go\` \u81EA\u5E26\u7684 \`dsh-go-guide\`\u3001\`dsh-go-plugin\`\u3001\`dsh-go-ui\` \u4EE5\u53CA\u7528\u6237\u6279\u51C6\u7684 \`phone-*\` \u624B\u673A\u6280\u80FD\u4F1A\u81EA\u52A8\u540C\u6B65\u5230\u5F53\u524D DSH Go \u6A21\u5F0F\u7684\u6280\u80FD\u76EE\u5F55\u4E2D\u3002
- \u4F7F\u7528 \`skill\` \u5DE5\u5177\u52A0\u8F7D\u5BF9\u5E94\u6280\u80FD\uFF08\u5982 \`dsh-go-guide\`\uFF09\uFF1B\u82E5\u6280\u80FD\u9644\u5E26\u5B50\u6587\u6863\uFF08\u5982 \`zh-04-phone-control.md\`\uFF09\uFF0C\u8C03\u7528 \`dshgo_read_phone_skill_doc({ skillName, path })\` \u5373\u53EF\u76F4\u63A5\u4ECE\u624B\u673A\u7AEF\u8BFB\u53D6\u5168\u6587\u3002
`
};
function renderPhoneSkillWithResources(doc) {
  const base = doc.content || "";
  if (!Array.isArray(doc.resourceFiles) || doc.resourceFiles.length === 0) {
    return base;
  }
  const filesList = doc.resourceFiles.map((f) => `- \`${f}\``).join("\n");
  return [
    base,
    "",
    "---",
    "## \u624B\u673A\u7AEF\u9644\u5E26\u6587\u6863\uFF08\u8BF7\u901A\u8FC7\u5DE5\u5177\u8BFB\u53D6\uFF09",
    `\u8BE5\u6280\u80FD\u6765\u81EA\u624B\u673A\u7AEF \`dsh-Go\`\uFF0CPC \u672C\u5730\u6587\u4EF6\u7CFB\u7EDF\u65E0\u6CD5\u76F4\u63A5\u8BFB\u53D6\u5176\u76F8\u5BF9\u8DEF\u5F84\u6587\u4EF6\u3002\u5982\u9700\u67E5\u9605\u4E0B\u5217\u4EFB\u4E00\u9644\u5E26\u6587\u6863\uFF0C\u8BF7\u8C03\u7528 \`dshgo_read_phone_skill_doc({ skillName: "${doc.name}", path: "<\u76F8\u5BF9\u8DEF\u5F84>" })\`\uFF1A`,
    filesList
  ].join("\n");
}
function mountScopedPhoneSkills(ctx, host) {
  let providerDisposer = null;
  let invalidateFn = null;
  let disposed = false;
  const invalidate = () => {
    try {
      invalidateFn?.();
    } catch {
    }
  };
  const attachSkills = (skillsSvc) => {
    if (disposed || providerDisposer) return;
    if (typeof skillsSvc.registerProvider !== "function") return;
    try {
      providerDisposer = skillsSvc.registerProvider((control) => {
        invalidateFn = control.invalidate;
        return {
          name: PHONE_SKILL_PROVIDER_NAME,
          async list() {
            const candidates = [
              {
                name: BUILTIN_DSH_GO_GUIDE_SKILL.name,
                description: BUILTIN_DSH_GO_GUIDE_SKILL.description,
                whenToUse: BUILTIN_DSH_GO_GUIDE_SKILL.whenToUse,
                invocation: BUILTIN_DSH_GO_GUIDE_SKILL.invocation,
                source: BUILTIN_DSH_GO_GUIDE_SKILL.source,
                provider: PHONE_SKILL_PROVIDER_NAME,
                rank: 580,
                locator: "__builtin__:guide",
                resourceBase: BUILTIN_DSH_GO_GUIDE_SKILL.resourceBase
              }
            ];
            if (!host.isAuthorized()) {
              return candidates;
            }
            const buckets = typeof host.getAllDeviceSkills === "function" ? host.getAllDeviceSkills() : [{ deviceId: "", deviceName: "\u624B\u673A dsh-Go", deviceSlug: "phone", skills: host.getPhoneSkills() }];
            const multiDevice = buckets.length > 1;
            const seen = /* @__PURE__ */ new Set([BUILTIN_DSH_GO_GUIDE_SKILL.name]);
            for (const bucket of buckets) {
              for (const s of bucket.skills) {
                if (!s || typeof s.name !== "string" || !SKILL_NAME_RE.test(s.name)) continue;
                if (typeof s.description !== "string" || !s.description.trim()) continue;
                const inv = s.invocation && typeof s.invocation === "object" ? {
                  modelInvocable: Boolean(s.invocation.modelInvocable),
                  userInvocable: Boolean(s.invocation.userInvocable)
                } : { modelInvocable: true, userInvocable: true };
                if (!inv.modelInvocable && !inv.userInvocable) continue;
                let exportedName = s.name;
                if (seen.has(exportedName) && multiDevice && bucket.deviceSlug) {
                  const slugPart = bucket.deviceSlug.replace(/_/g, "-").replace(/[^a-z0-9-]/g, "");
                  const prefixed = `${slugPart}-${s.name}`;
                  if (SKILL_NAME_RE.test(prefixed)) exportedName = prefixed;
                }
                if (seen.has(exportedName)) continue;
                seen.add(exportedName);
                const hasDocs = Array.isArray(s.resourceFiles) && s.resourceFiles.length > 0;
                const devTag = multiDevice ? `\u624B\u673A ${bucket.deviceName}` : "\u624B\u673A dsh-Go";
                const devHint = multiDevice && bucket.deviceSlug ? `, device: "${bucket.deviceSlug}"` : "";
                candidates.push({
                  name: exportedName,
                  description: `[${devTag}] ${s.description}`,
                  ...typeof s.whenToUse === "string" && s.whenToUse ? { whenToUse: s.whenToUse } : {},
                  invocation: inv,
                  source: "dsh-go-phone",
                  provider: PHONE_SKILL_PROVIDER_NAME,
                  rank: 590,
                  locator: bucket.deviceId ? `phone:${bucket.deviceId}:${s.name}` : `phone::${s.name}`,
                  resourceBase: {
                    kind: "opaque",
                    description: hasDocs ? `${devTag} \u6280\u80FD\uFF08\u542B ${s.resourceFiles.length} \u4EFD\u9644\u5E26\u6587\u6863\uFF09\uFF0C\u8BF7\u4F7F\u7528 dshgo_read_phone_skill_doc({ skillName: "${s.name}", path${devHint} }) \u8BFB\u53D6\u3002` : `${devTag} \u540C\u6B65\u6280\u80FD\uFF08${s.name}\uFF09\u3002`
                  }
                });
              }
            }
            return candidates;
          },
          async get(candidate) {
            if (candidate.locator === "__builtin__:guide") {
              return BUILTIN_DSH_GO_GUIDE_SKILL;
            }
            if (!candidate.locator.startsWith("phone:")) return void 0;
            const rest = candidate.locator.slice("phone:".length);
            const sep = rest.indexOf(":");
            const deviceId = sep >= 0 ? rest.slice(0, sep) : "";
            const phoneName = sep >= 0 ? rest.slice(sep + 1) : rest;
            const doc = await host.getPhoneSkillDocument(phoneName, deviceId || void 0);
            if (!doc || typeof doc.content !== "string") return void 0;
            const hasDocs = Array.isArray(doc.resourceFiles) && doc.resourceFiles.length > 0;
            return {
              name: candidate.name,
              description: candidate.description,
              ...candidate.whenToUse ? { whenToUse: candidate.whenToUse } : {},
              invocation: candidate.invocation,
              source: candidate.source,
              provider: PHONE_SKILL_PROVIDER_NAME,
              content: renderPhoneSkillWithResources(doc),
              resourceBase: {
                kind: "opaque",
                description: hasDocs ? `\u624B\u673A\u7AEF dsh-Go \u6280\u80FD\uFF08\u542B ${doc.resourceFiles.length} \u4EFD\u9644\u5E26\u6587\u6863\uFF09\uFF0C\u8BF7\u4F7F\u7528 dshgo_read_phone_skill_doc({ skillName: "${doc.name}", path }) \u8BFB\u53D6\u3002` : `\u624B\u673A\u7AEF dsh-Go \u540C\u6B65\u6280\u80FD\uFF08${doc.name}\uFF09\u3002`
              }
            };
          }
        };
      });
    } catch {
    }
  };
  if (typeof ctx.inject === "function") {
    ctx.inject(["skills"], (scoped) => {
      if (scoped.skills) attachSkills(scoped.skills);
    });
  } else {
    const existing = ctx.get?.("skills");
    if (existing) attachSkills(existing);
  }
  const onUpdated = () => invalidate();
  host.on("skills-updated", onUpdated);
  host.on("state", onUpdated);
  return {
    invalidate,
    dispose: () => {
      disposed = true;
      host.off("skills-updated", onUpdated);
      host.off("state", onUpdated);
      invalidateFn = null;
      if (providerDisposer) {
        try {
          providerDisposer();
        } catch {
        }
        providerDisposer = null;
      }
    }
  };
}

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
var READ_ONLY_TOOL_RE = /(screen|screenshot|ui|tree|list|get|status|info|read|query|inspect)/i;
function isReadOnlyPhoneTool(def) {
  return Boolean(def.isConcurrencySafe) || READ_ONLY_TOOL_RE.test(def.name);
}
function buildProxyToolName(originalName, prefix = "dshgo__") {
  const safePrefix = prefix.replace(/[^A-Za-z0-9_-]/g, "_");
  const safeBody = originalName.replace(/[^A-Za-z0-9_-]/g, "_");
  const full = `${safePrefix}${safeBody}`;
  if (full.length <= 64) return full;
  const hash = createHash("sha256").update(originalName, "utf8").digest("hex").slice(0, 8);
  const maxBodyLen = Math.max(1, 64 - safePrefix.length - 1 - hash.length);
  return `${safePrefix}${safeBody.slice(0, maxBodyLen)}_${hash}`;
}
function filterAndProjectPhoneTools(tools, options = {}) {
  const prefix = options.prefix ?? "dshgo__";
  const include = Array.isArray(options.include) && options.include.length > 0 ? options.include : null;
  const exclude = new Set(Array.isArray(options.exclude) ? options.exclude : []);
  const result = [];
  for (const def of tools) {
    if (exclude.has(def.name)) continue;
    if (include && !include.some((pat) => pat.endsWith("*") ? def.name.startsWith(pat.slice(0, -1)) : def.name === pat)) {
      continue;
    }
    const proxyName = buildProxyToolName(def.name, prefix);
    result.push({
      def,
      info: {
        originalName: def.name,
        proxyName,
        source: def.source || "phone",
        description: def.description,
        readOnly: isReadOnlyPhoneTool(def)
      }
    });
  }
  return result;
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
function renderPersistedBlocks(blocks, fallbackValue) {
  if (Array.isArray(blocks) && blocks.length > 0) {
    const rendered = [];
    for (const b of blocks) {
      if (b.type === "image" && isValidImageAttachmentRef(b.attachment)) {
        rendered.push({ type: "image", attachment: b.attachment });
      } else if (b.type === "text" && typeof b.text === "string") {
        rendered.push({ type: "text", text: b.text });
      } else {
        rendered.push({ type: "text", text: JSON.stringify(b) });
      }
    }
    if (rendered.length > 0) return rendered;
  }
  return [{ type: "text", text: JSON.stringify(fallbackValue ?? null, null, 2) }];
}
var ReliableToolBus = class {
  ctx;
  host;
  prefix;
  include;
  exclude;
  waitReadyTimeoutMs;
  phoneRunIdleEndMs;
  toolsService = null;
  attachmentsService = null;
  systemPromptService = null;
  staticDisposers = [];
  dynamicDisposers = [];
  lifecycleDisposers = [];
  watchedEventTargets = /* @__PURE__ */ new WeakSet();
  promptDisposer = null;
  synced = [];
  writeQueue = Promise.resolve();
  phoneInFlight = 0;
  phoneControlActive = false;
  activePhoneRun = null;
  touchedDevices = /* @__PURE__ */ new Set();
  phoneRunIdleTimer = null;
  constructor(ctx, host, options = {}) {
    this.ctx = ctx;
    this.host = host;
    this.prefix = options.prefix ?? "dshgo__";
    this.include = Array.isArray(options.include) && options.include.length > 0 ? options.include : null;
    this.exclude = new Set(Array.isArray(options.exclude) ? options.exclude : []);
    this.waitReadyTimeoutMs = options.waitReadyTimeoutMs ?? 8e3;
    this.phoneRunIdleEndMs = typeof options.phoneRunIdleEndMs === "number" ? options.phoneRunIdleEndMs : 0;
  }
  clearPhoneRunIdleTimer() {
    if (this.phoneRunIdleTimer) {
      clearTimeout(this.phoneRunIdleTimer);
      this.phoneRunIdleTimer = null;
    }
  }
  schedulePhoneRunIdleEnd() {
    this.clearPhoneRunIdleTimer();
    if (!this.phoneControlActive || this.phoneInFlight > 0 || this.phoneRunIdleEndMs <= 0) return;
    this.phoneRunIdleTimer = setTimeout(() => {
      this.phoneRunIdleTimer = null;
      if (this.phoneControlActive && this.phoneInFlight === 0) {
        void this.endActivePhoneControl("other");
      }
    }, this.phoneRunIdleEndMs);
    this.phoneRunIdleTimer.unref?.();
  }
  async endActivePhoneControl(completion = "other") {
    this.clearPhoneRunIdleTimer();
    const target = this.activePhoneRun;
    const devices = [...this.touchedDevices];
    this.phoneControlActive = false;
    this.activePhoneRun = null;
    this.touchedDevices.clear();
    if (!this.host.endPhoneRun) {
      return { ok: true, ended: false, reason: "unsupported" };
    }
    try {
      if (devices.length === 0) {
        const res = await this.host.endPhoneRun({
          ...target ? { sessionId: target.sessionId, runId: target.runId } : {},
          completion
        });
        return { ok: Boolean(res?.ok), ended: Boolean(res?.ended), ...res?.reason ? { reason: res.reason } : {} };
      }
      const results = await Promise.all(
        devices.map(
          (devId) => this.host.endPhoneRun({
            device: devId,
            ...target ? { sessionId: target.sessionId, runId: target.runId } : {},
            completion
          })
        )
      );
      return {
        ok: results.every((r) => Boolean(r?.ok)),
        ended: results.some((r) => Boolean(r?.ended))
      };
    } catch (err) {
      return { ok: false, ended: false, reason: err instanceof Error ? err.message : String(err) };
    }
  }
  attachEventTarget(target) {
    if (!target || typeof target !== "object" || typeof target.on !== "function") return;
    if (this.watchedEventTargets.has(target)) return;
    this.watchedEventTargets.add(target);
    const onSessionEvent = (...args) => {
      if (!this.phoneControlActive || this.phoneInFlight > 0) return;
      const evt = args.length > 1 ? args[1] : args[0];
      if (!evt || typeof evt !== "object") return;
      const type = typeof evt.type === "string" ? evt.type : "";
      if (type === "turn/end" || type === "run/end" || type === "agent/idle" || type === "session/idle") {
        void this.endActivePhoneControl("other");
        return;
      }
      if (type === "assistant/message" || type === "message/assistant") {
        const dataObj = evt.data;
        const msgObj = dataObj?.message ?? evt.message;
        const blocks = Array.isArray(evt.blocks) ? evt.blocks : Array.isArray(msgObj?.content) ? msgObj.content : [];
        const hasToolCall = blocks.some(
          (b) => b && typeof b === "object" && (b.type === "tool-call" || b.type === "tool_use")
        );
        if (!hasToolCall) {
          void this.endActivePhoneControl("other");
        }
      }
    };
    const onAgentStatus = (...args) => {
      if (!this.phoneControlActive || this.phoneInFlight > 0) return;
      const payload = args.length > 1 ? args[1] : args[0];
      if (payload && typeof payload === "object" && payload.status === "idle") {
        void this.endActivePhoneControl("other");
      }
    };
    const onAgentCreated = (payload) => {
      const agent = payload?.agent;
      if (agent?.ctx) {
        this.attachEventTarget(agent.ctx);
      }
    };
    const register = (ev, fn) => {
      try {
        const d = target.on(ev, fn);
        if (typeof d === "function") this.lifecycleDisposers.push(d);
      } catch {
      }
    };
    register("session/event", onSessionEvent);
    register("agent/status", onAgentStatus);
    register("agent/idle", () => {
      if (this.phoneControlActive && this.phoneInFlight === 0) {
        void this.endActivePhoneControl("other");
      }
    });
    register("agent/created", onAgentCreated);
  }
  installTurnEndListeners() {
    this.attachEventTarget(this.ctx);
    if (this.ctx.root && this.ctx.root !== this.ctx) {
      this.attachEventTarget(this.ctx.root);
    }
    try {
      const agentsSvc = this.ctx.get?.("agents");
      if (agentsSvc && typeof agentsSvc.list === "function") {
        for (const agent of agentsSvc.list()) {
          if (agent?.ctx) this.attachEventTarget(agent.ctx);
        }
      }
    } catch {
    }
  }
  getSyncedTools() {
    return [...this.synced];
  }
  resolveAttachments() {
    if (this.attachmentsService) return this.attachmentsService;
    try {
      const found = this.ctx.get?.("attachments");
      if (found) {
        this.attachmentsService = found;
        return found;
      }
    } catch {
    }
    return null;
  }
  enqueueWrite(task) {
    const next = this.writeQueue.then(task, task);
    this.writeQueue = next.then(
      () => void 0,
      () => void 0
    );
    return next;
  }
  attach(onReady) {
    this.installTurnEndListeners();
    const mountTools = (tools) => {
      if (this.toolsService === tools) return;
      this.toolsService = tools;
      this.registerStaticTools();
      onReady?.();
    };
    const mountAttachments = (att) => {
      this.attachmentsService = att;
    };
    const mountPrompt = (sp) => {
      this.systemPromptService = sp;
      this.refreshSystemPrompt();
    };
    if (typeof this.ctx.inject === "function") {
      this.ctx.inject(["tools", "attachments"], (scoped) => {
        if (scoped.attachments) mountAttachments(scoped.attachments);
        if (scoped.tools) mountTools(scoped.tools);
      });
      this.ctx.inject(["tools"], (scoped) => {
        if (scoped.tools) mountTools(scoped.tools);
      });
      this.ctx.inject(["attachments"], (scoped) => {
        if (scoped.attachments) mountAttachments(scoped.attachments);
      });
      this.ctx.inject(["systemPrompt"], (scoped) => {
        if (scoped.systemPrompt) mountPrompt(scoped.systemPrompt);
      });
    } else {
      const att = this.ctx.get?.("attachments");
      if (att) mountAttachments(att);
      const t = this.ctx.get?.("tools");
      if (t) mountTools(t);
      const sp = this.ctx.get?.("systemPrompt");
      if (sp) mountPrompt(sp);
    }
  }
  /**
   * Sync dynamic proxy registrations for all connected phones.
   * - Single connected phone: uses `<prefix><toolName>` (e.g. `dshgo__mcp__phone__tap`) bound to that deviceId.
   * - Multi-phone: isolates each device strictly under `<prefix><deviceSlug>__<toolName>` bound to its exact deviceId.
   */
  syncPhoneTools(toolsOrBuckets) {
    this.clearDynamicTools();
    if (!this.toolsService) {
      this.refreshSystemPrompt();
      return [];
    }
    const buckets = Array.isArray(toolsOrBuckets) && toolsOrBuckets.length > 0 && "tools" in toolsOrBuckets[0] ? toolsOrBuckets : [
      {
        deviceId: "__active__",
        deviceName: "\u624B\u673A",
        deviceSlug: "phone",
        tools: toolsOrBuckets
      }
    ];
    const multiDevice = buckets.length > 1;
    const mounted = [];
    for (const bucket of buckets) {
      const effectivePrefix = multiDevice ? `${this.prefix}${bucket.deviceSlug}__` : this.prefix;
      const targetDevice = bucket.deviceId === "__active__" ? void 0 : bucket.deviceId;
      const projected = filterAndProjectPhoneTools(bucket.tools, {
        prefix: effectivePrefix,
        include: this.include ?? void 0,
        exclude: [...this.exclude]
      });
      for (const { def, info } of projected) {
        const enrichedInfo = {
          ...info,
          ...targetDevice ? { deviceId: targetDevice, deviceName: bucket.deviceName, deviceSlug: bucket.deviceSlug } : {}
        };
        const parameters = def.parameters && typeof def.parameters === "object" ? def.parameters : { type: "object", properties: {} };
        const runInvocation = async (args, exec) => {
          if (exec?.agent?.ctx) {
            this.attachEventTarget(exec.agent.ctx);
          }
          const isPhoneControl = def.name.startsWith("mcp__phone__");
          if (isPhoneControl) {
            this.clearPhoneRunIdleTimer();
            this.phoneInFlight += 1;
            this.phoneControlActive = true;
            if (targetDevice) this.touchedDevices.add(targetDevice);
            const sidCandidate = typeof exec?.sessionId === "string" && exec.sessionId.trim() || typeof exec?.session?.id === "string" && exec.session.id.trim() || typeof exec?.agent?.session?.id === "string" && exec.agent.session.id.trim() || "";
            const sid = sidCandidate || this.activePhoneRun?.sessionId || `pc_bridge_${randomUUID().slice(0, 8)}`;
            const rid = typeof exec?.runId === "string" && exec.runId.trim() || this.activePhoneRun?.runId || `run_${randomUUID().slice(0, 8)}`;
            this.activePhoneRun = { sessionId: sid, runId: rid };
          }
          try {
            try {
              await this.host.waitUntilReady(this.waitReadyTimeoutMs, targetDevice);
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              return sanitizeLosslessJson({
                ok: false,
                error: {
                  code: "phone_reconnecting",
                  message: msg,
                  retryable: true
                },
                renderedBlocks: [
                  {
                    type: "text",
                    text: `\u624B\u673A\u5DE5\u5177 ${def.name}${multiDevice ? ` (${bucket.deviceName})` : ""} \u6682\u4E0D\u53EF\u7528\uFF1A${msg}`
                  }
                ]
              });
            }
            const res = await this.host.executePhoneTool(def.name, args || {}, {
              device: targetDevice,
              signal: exec?.signal,
              idempotent: info.readOnly,
              ...this.activePhoneRun && isPhoneControl ? { sessionId: this.activePhoneRun.sessionId, runId: this.activePhoneRun.runId } : {}
            });
            if (res?.ok === false) {
              const errMsg = res.error?.message || "unknown error";
              const hint = res.error?.hint;
              return sanitizeLosslessJson({
                ok: false,
                error: res.error ?? { code: "execution_failed", message: errMsg },
                renderedBlocks: [
                  {
                    type: "text",
                    text: `\u624B\u673A\u5DE5\u5177 ${def.name} \u6267\u884C\u5931\u8D25\uFF1A${errMsg}${hint ? `\uFF08\u63D0\u793A\uFF1A${hint}\uFF09` : ""}`
                  }
                ]
              });
            }
            const persistedBlocks = [];
            if (Array.isArray(res?.blocks) && res.blocks.length > 0) {
              let imgIdx = 0;
              for (const b of res.blocks) {
                if (b.type === "image" && typeof b.data === "string" && b.data.length > 0) {
                  imgIdx += 1;
                  const block = await persistImageToBlock(
                    this.resolveAttachments(),
                    b.data,
                    b.mimeType,
                    `${bucket.deviceSlug}-${def.name}-${imgIdx}`
                  );
                  persistedBlocks.push(block);
                } else if (b.type === "text" && typeof b.text === "string") {
                  persistedBlocks.push({ type: "text", text: b.text });
                } else {
                  persistedBlocks.push({ type: "text", text: JSON.stringify(b) });
                }
              }
            } else {
              persistedBlocks.push({
                type: "text",
                text: JSON.stringify(res?.value ?? res ?? null, null, 2)
              });
            }
            return sanitizeLosslessJson({
              ok: true,
              value: res?.value ?? null,
              renderedBlocks: persistedBlocks
            });
          } finally {
            if (isPhoneControl) {
              this.phoneInFlight = Math.max(0, this.phoneInFlight - 1);
              if (this.phoneInFlight === 0) {
                this.schedulePhoneRunIdleEnd();
              }
            }
          }
        };
        try {
          const deviceTag = multiDevice ? `\u8BBE\u5907: ${bucket.deviceName} (${bucket.deviceSlug}) \xB7 ` : "";
          const dispose = this.toolsService.register({
            name: enrichedInfo.proxyName,
            description: `[${deviceTag}\u624B\u673A dsh-Go \u5DE5\u5177 \xB7 ${info.source}] ${def.description}`,
            parameters,
            output: {
              schema: { type: "object", additionalProperties: true },
              render: (_args, value) => {
                const v = value;
                return renderPersistedBlocks(v?.renderedBlocks, value);
              }
            },
            isConcurrencySafe: () => info.readOnly,
            execute: async (args, exec) => {
              if (info.readOnly) {
                return runInvocation(args, exec);
              }
              return this.enqueueWrite(() => runInvocation(args, exec));
            }
          });
          this.dynamicDisposers.push(dispose);
          mounted.push(enrichedInfo);
        } catch {
        }
      }
    }
    this.synced = mounted;
    this.refreshSystemPrompt();
    return mounted;
  }
  clearDynamicTools() {
    for (const d of this.dynamicDisposers) {
      try {
        d();
      } catch {
      }
    }
    this.dynamicDisposers = [];
    this.synced = [];
  }
  refreshSystemPrompt() {
    if (this.promptDisposer) {
      try {
        this.promptDisposer();
      } catch {
      }
      this.promptDisposer = null;
    }
    if (!this.systemPromptService) return;
    const toolScope = this.host.getToolScope();
    const ctrl = this.host.getControlMode();
    const supState = this.host.getSupervisorState();
    const summary = sanitizeLosslessJson(this.host.getStateSummary());
    const deviceName = typeof summary?.deviceName === "string" && summary.deviceName ? summary.deviceName : null;
    const effectiveSynced = this.synced.length > 0 ? this.synced : supState === "ready" && typeof this.host.getPhoneTools === "function" ? filterAndProjectPhoneTools(this.host.getPhoneTools(), {
      prefix: this.prefix,
      include: this.include ?? void 0,
      exclude: [...this.exclude]
    }).map((item) => item.info) : [];
    const lines = [
      "## DSH Go \u624B\u673A\u6865\u63A5\u80FD\u529B (v2)",
      `- \u5F53\u524D\u8FDE\u63A5\u72B6\u6001\uFF1A**${supState}**${deviceName ? `\uFF08\u8BBE\u5907\uFF1A${deviceName}\uFF09` : ""}\uFF08\u7EDF\u4E00 ADB \u96A7\u9053\u627F\u8F7D 60fps \u6295\u5C4F\u4E0E\u5DE5\u5177\u8C03\u7528\uFF09\u3002`,
      `- \u5F53\u524D\u5DE5\u5177\u534F\u4F5C\u8303\u56F4\uFF1A**${toolScope === "collaborate" ? "\u8DE8\u7AEF\u534F\u4F5C (collaborate\uFF1A\u540C\u65F6\u5F00\u653E\u624B\u673A\u5DE5\u5177\u4E0E PC \u672C\u5730\u5DE5\u5177)" : "\u4EC5\u63A7\u5236\u624B\u673A (phone-only\uFF1A\u4EC5\u6302\u8F7D\u624B\u673A\u7AEF\u5DE5\u5177\uFF0C\u9694\u79BB PC \u672C\u5730\u5DE5\u5177)"}**\u3002`,
      `- \u4EBA\u5DE5\u9762\u677F\u63A5\u7BA1\u72B6\u6001\uFF1A${ctrl === "takeover" ? "\u7528\u6237\u6B63\u5728\u63A5\u7BA1\u64CD\u63A7\u9762\u677F" : "\u9762\u677F\u5904\u4E8E\u4EC5\u67E5\u770B\u6A21\u5F0F"}\uFF08\u6CE8\u610F\uFF1A\u4EC5\u67E5\u770B\u6A21\u5F0F\u53EA\u9650\u5236\u7528\u6237\u5728\u53F3\u4FA7\u9762\u677F\u7684\u9F20\u6807\u70B9\u51FB\uFF0C\u4E0D\u5F71\u54CD\u4F60\u6B63\u5E38\u8C03\u7528\u624B\u673A\u5DE5\u5177\uFF09\u3002`
    ];
    if (effectiveSynced.length > 0) {
      const sample = effectiveSynced.slice(0, 12).map((t) => `\`${t.proxyName}\``).join("\u3001");
      lines.push(
        `- \u5DF2\u540C\u6B65 ${effectiveSynced.length} \u4E2A\u624B\u673A dsh-Go \u5DE5\u5177\uFF08\u524D\u7F00 \`${this.prefix}\`\uFF09\uFF1A${sample}${effectiveSynced.length > 12 ? " \u7B49" : ""}\u3002\u622A\u5C4F\u53EF\u4F7F\u7528 \`dshgo_screenshot\` \u6216 \`${this.prefix}mcp__phone__screen\`\u3002`,
        `- \u5E38\u7528\u64CD\u4F5C\u63D0\u793A\uFF1A\u6253\u5F00 DSH Go \u6216\u7CFB\u7EDF\u5E94\u7528\u53EF\u76F4\u63A5\u8C03\u7528 \`${this.prefix}mcp__phone__open({ app: "DSH Go" })\`\uFF08\u65E0\u9700\u5148\u5728 apps \u5217\u8868\u4E2D\u67E5\u5230\uFF09\uFF1B\u82E5 \`tap\` \u8FD4\u56DE\u754C\u9762\u6587\u672C\u672A\u53D8\u5316\uFF0C\u8BF7\u8C03\u7528 \`dshgo_screenshot\` \u6838\u5B9E\u662F\u5426\u6709\u6D6E\u5C42/\u5F39\u7A97\u906E\u6321\uFF1B\u4EC5 \`android_shell\` \u9700\u624B\u673A\u7AEF\u5F00\u542F Shizuku \u6216\u81EA\u8FDE ADB\u3002`,
        `- \u624B\u673A\u63A7\u5236\u60AC\u6D6E\u6761\u81EA\u52A8\u7BA1\u7406\uFF1A\u6574\u8F6E\u5BF9\u8BDD\u7ED3\u675F\u65F6\u4F1A\u81EA\u52A8\u901A\u77E5\u624B\u673A\u7AEF \`dsh-Go\` \u5173\u95ED\u63A7\u5236\u60AC\u6D6E\u6761\u4E14\u4FDD\u6301\u5F53\u524D\u76EE\u6807\u5E94\u7528\u5728\u524D\u53F0\uFF0C\u4E5F\u53EF\u8C03\u7528 \`dshgo_end_phone_control\` \u7ACB\u5373\u5173\u95ED\u3002`
      );
    } else if (supState === "ready") {
      lines.push("- \u624B\u673A\u5DF2\u8FDE\u63A5\uFF0C\u6B63\u5728\u540C\u6B65\u624B\u673A\u7AEF dsh-Go \u5DE5\u5177\u5217\u8868\uFF0C\u53EF\u5148\u8C03\u7528 `dshgo_bridge_status` \u6216 `dshgo_screenshot`\u3002");
    } else if (supState === "disconnected") {
      lines.push("- \u5F53\u524D\u5DF2\u624B\u52A8\u65AD\u5F00\u624B\u673A\u8FDE\u63A5\uFF08\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF09\uFF0C\u8BF7\u63D0\u793A\u7528\u6237\u5728\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u6216\u8BBE\u7F6E\u9875\u70B9\u51FB\u300C\u8FDE\u63A5\u624B\u673A\u300D\u6062\u590D\u8FDE\u63A5\u3002");
    } else if (supState === "connecting") {
      lines.push("- \u6B63\u5728\u81EA\u52A8\u91CD\u8FDE\u624B\u673A\uFF0C\u5DF2\u6302\u8F7D\u7684\u624B\u673A\u5DE5\u5177\u5728\u91CD\u8FDE\u7A97\u53E3\u5185\u4F1A\u81EA\u52A8\u7B49\u5F85\u5E76\u6062\u590D\u3002");
    } else {
      lines.push("- \u624B\u673A\u7AEF\u5C1A\u672A\u914D\u5BF9\uFF0C\u8BF7\u63D0\u793A\u7528\u6237\u5728\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u5B8C\u6210\u9996\u6B21\u4E00\u952E\u914D\u5BF9\u3002");
    }
    const phoneSkills = typeof this.host.getPhoneSkills === "function" ? this.host.getPhoneSkills() : [];
    const skillNames = ["dsh-go-phone-control-guide", ...phoneSkills.map((s) => s.name).filter((n) => n !== "dsh-go-phone-control-guide")];
    const skillSample = skillNames.slice(0, 10).map((n) => `\`${n}\``).join("\u3001");
    lines.push(
      `- \u4E13\u5C5E\u6307\u5357\u4E0E\u624B\u673A\u7AEF Skills\uFF08\u4EC5\u5728 DSH Go \u6A21\u5F0F\u542F\u7528\uFF09\uFF1A\u5DF2\u6302\u8F7D ${skillNames.length} \u9879\uFF08${skillSample}${skillNames.length > 10 ? " \u7B49" : ""}\uFF09\u3002\u53EF\u901A\u8FC7 \`skill\` \u5DE5\u5177\u67E5\u9605\u5B8C\u6574\u64CD\u4F5C\u89C4\u8303\u4E0E\u624B\u673A\u7AEF\u6307\u5357\uFF1B\u82E5\u624B\u673A\u6280\u80FD\u9644\u5E26\u5B50\u6587\u6863\uFF08\u5982 \`zh-04-phone-control.md\`\uFF09\uFF0C\u53EF\u8C03\u7528 \`dshgo_read_phone_skill_doc({ skillName, path })\` \u76F4\u63A5\u8BFB\u53D6\u3002`
    );
    try {
      this.promptDisposer = this.systemPromptService.section({
        name: "plugin:dsh-go-bridge-preset",
        order: 10160,
        text: lines.join("\n"),
        interpolate: false
      });
    } catch {
    }
  }
  registerStaticTools() {
    for (const d of this.staticDisposers) {
      try {
        d();
      } catch {
      }
    }
    this.staticDisposers = [];
    if (!this.toolsService) return;
    const reg = (def) => {
      try {
        this.staticDisposers.push(this.toolsService.register(def));
      } catch {
      }
    };
    reg({
      name: "dshgo_bridge_status",
      description: "\u67E5\u770B\u5F53\u524D\u8FDE\u63A5\u7684\u624B\u673A\u8BBE\u5907\u3001ADB \u4F20\u8F93\u901A\u9053\u3001\u6295\u5C4F\u72B6\u6001\u3001\u5DF2\u540C\u6B65\u5DE5\u5177\u6570\u91CF\u4E0E\u534F\u4F5C\u8303\u56F4\u3002",
      parameters: { type: "object", properties: {} },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => true,
      execute: async () => sanitizeLosslessJson(this.host.getStateSummary())
    });
    reg({
      name: "dshgo_end_phone_control",
      description: "\u4E3B\u52A8\u7ED3\u675F\u624B\u673A\u7AEF dsh-Go \u5F53\u524D\u64CD\u63A7\u72B6\u6001\u5E76\u5173\u95ED\u624B\u673A\u5C4F\u5E55\u4E0A\u7684\u63A7\u5236\u60AC\u6D6E\u6761\uFF0C\u540C\u65F6\u4FDD\u6301\u5F53\u524D\u76EE\u6807\u5E94\u7528\u5728\u524D\u53F0\uFF08\u9ED8\u8BA4\u5728\u6574\u8F6E\u5BF9\u8BDD\u7ED3\u675F\u65F6\u81EA\u52A8\u5173\u95ED\uFF0C\u4E5F\u53EF\u624B\u52A8\u7ACB\u5373\u5173\u95ED\uFF09\u3002",
      parameters: {
        type: "object",
        properties: {
          completion: { type: "string", description: "\u53EF\u9009\uFF1A\u7ED3\u675F\u539F\u56E0\uFF0C\u9ED8\u8BA4 other\uFF08\u5173\u95ED\u60AC\u6D6E\u6761\u4E14\u4E0D\u5207\u56DE DSH Go \u524D\u53F0\uFF09" }
        }
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => true,
      execute: async (args) => sanitizeLosslessJson(
        await this.endActivePhoneControl(
          typeof args?.completion === "string" && args.completion.trim() ? args.completion.trim() : "other"
        )
      )
    });
    reg({
      name: "dshgo_read_phone_skill_doc",
      description: "\u8BFB\u53D6\u624B\u673A\u7AEF dsh-Go \u67D0\u4E2A\u5DF2\u540C\u6B65 Skill \u76EE\u5F55\u4E0B\u7684\u9644\u5E26\u53C2\u8003\u6587\u6863\uFF08\u5982 dsh-go-guide \u7684 zh-04-phone-control.md\uFF09\u3002\u652F\u6301\u4F20\u5165 device \u533A\u5206\u591A\u53F0\u624B\u673A\u3002",
      parameters: {
        type: "object",
        properties: {
          skillName: { type: "string", description: "\u624B\u673A\u7AEF Skill \u540D\u79F0\uFF0C\u4F8B\u5982 dsh-go-guide" },
          path: { type: "string", description: "\u8BE5 Skill \u76EE\u5F55\u5185\u7684\u76F8\u5BF9\u6587\u4EF6\u8DEF\u5F84\uFF0C\u4F8B\u5982 zh-04-phone-control.md" },
          device: { type: "string", description: "\u53EF\u9009\uFF1A\u76EE\u6807\u624B\u673A\u7684 deviceId\u3001deviceSlug \u6216\u8BBE\u5907\u540D\uFF0C\u9ED8\u8BA4\u5F53\u524D\u6D3B\u52A8\u624B\u673A" }
        },
        required: ["skillName", "path"]
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => {
          const val = v;
          if (val?.ok && typeof val.content === "string") {
            return [{ type: "text", text: `# ${val.skillName}/${val.path}

${val.content}` }];
          }
          return [{ type: "text", text: JSON.stringify(v, null, 2) }];
        }
      },
      isConcurrencySafe: () => true,
      execute: async (args) => {
        if (typeof this.host.readPhoneSkillResource !== "function") {
          return sanitizeLosslessJson({ ok: false, error: "\u5F53\u524D\u5BBF\u4E3B\u4E0D\u652F\u6301\u8BFB\u53D6\u624B\u673A\u7AEF Skill \u6587\u6863" });
        }
        await this.host.waitUntilReady(this.waitReadyTimeoutMs, args?.device);
        const doc = await this.host.readPhoneSkillResource(
          String(args.skillName || "").trim(),
          String(args.path || "").trim(),
          args?.device
        );
        return sanitizeLosslessJson(doc);
      }
    });
    reg({
      name: "dshgo_screenshot",
      description: "\u901A\u8FC7 ADB \u622A\u53D6\u6307\u5B9A\u624B\u673A\uFF08\u9ED8\u8BA4\u5F53\u524D\u6295\u5C4F\u624B\u673A\uFF09\u7684\u7269\u7406\u4E3B\u5C4F (displayId=0) \u6216\u6307\u5B9A\u5C4F\u5E55\u753B\u9762\uFF0C\u5E76\u6301\u4E45\u5316\u4E3A\u6807\u51C6 DSH \u56FE\u7247\u9644\u4EF6\u3002",
      parameters: {
        type: "object",
        properties: {
          displayId: { type: "integer", description: "\u53EF\u9009\uFF1A\u663E\u793A\u5C4F ID\uFF0C\u9ED8\u8BA4 0\uFF08\u7269\u7406\u4E3B\u5C4F\uFF09" },
          device: { type: "string", description: "\u53EF\u9009\uFF1A\u76EE\u6807\u624B\u673A\u7684 deviceId\u3001deviceSlug \u6216\u8BBE\u5907\u540D\uFF0C\u9ED8\u8BA4\u5F53\u524D\u6295\u5C4F\u624B\u673A" }
        }
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => {
          const val = v;
          return renderPersistedBlocks(val?.renderedBlocks, v);
        }
      },
      isConcurrencySafe: () => true,
      execute: async (args) => {
        await this.host.waitUntilReady(this.waitReadyTimeoutMs, args?.device);
        const shot = await this.host.capturePhoneScreenshot(args?.displayId, args?.device);
        const data = shot.base64Data || shot.base64Png;
        const mimeType = shot.mimeType || "image/png";
        const imageBlock = await persistImageToBlock(
          this.resolveAttachments(),
          data,
          mimeType,
          `dshgo_screenshot_d${shot.displayId}`
        );
        const renderedBlocks = [
          {
            type: "text",
            text: `\u624B\u673A\u5C4F\u5E55\u622A\u56FE (displayId=${shot.displayId}, ${shot.width}x${shot.height})`
          },
          imageBlock
        ];
        return sanitizeLosslessJson({
          ok: true,
          displayId: shot.displayId,
          width: shot.width,
          height: shot.height,
          ...imageBlock.type === "image" ? { attachment: imageBlock.attachment } : {},
          renderedBlocks
        });
      }
    });
    reg({
      name: "dshgo_adb_action",
      description: "\u901A\u8FC7 ADB \u5411\u6307\u5B9A\u624B\u673A\u53D1\u9001\u70B9\u51FB\u3001\u6ED1\u52A8\u3001\u8F93\u5165\u3001\u6309\u952E\u6216\u542F\u52A8\u5E94\u7528\u6307\u4EE4\uFF08\u5199\u5165\u64CD\u4F5C\u81EA\u52A8\u4E32\u884C\u6392\u961F\u6267\u884C\uFF09\u3002",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["tap", "swipe", "text", "keyevent", "launch"] },
          params: {
            type: "object",
            description: "\u52A8\u4F5C\u53C2\u6570\uFF0C\u5982 {x,y} / {x1,y1,x2,y2,durationMs} / {text} / {keyCode} / {packageName}"
          },
          device: { type: "string", description: "\u53EF\u9009\uFF1A\u76EE\u6807\u624B\u673A\u7684 deviceId\u3001deviceSlug \u6216\u8BBE\u5907\u540D\uFF0C\u9ED8\u8BA4\u5F53\u524D\u6295\u5C4F\u624B\u673A" }
        },
        required: ["action"]
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => false,
      execute: async (args) => this.enqueueWrite(async () => {
        await this.host.waitUntilReady(this.waitReadyTimeoutMs, args?.device);
        return sanitizeLosslessJson(await this.host.runAdbAction(args.action, args.params || {}, args?.device));
      })
    });
  }
  dispose() {
    this.clearPhoneRunIdleTimer();
    if (this.phoneControlActive) {
      void this.endActivePhoneControl("disposed");
    }
    for (const d of this.lifecycleDisposers) {
      try {
        d();
      } catch {
      }
    }
    this.lifecycleDisposers = [];
    this.clearDynamicTools();
    for (const d of this.staticDisposers) {
      try {
        d();
      } catch {
      }
    }
    this.staticDisposers = [];
    if (this.promptDisposer) {
      try {
        this.promptDisposer();
      } catch {
      }
      this.promptDisposer = null;
    }
  }
};

// src/host/preset-tools.ts
var name = "dsh-go-preset-tools";
function getCollaborationPlugins() {
  return [
    { pkg: "@deepseek-ai/dsh-tool-fs", config: { applyPatch: false } },
    { pkg: "@deepseek-ai/dsh-tool-fs-search", config: { sampleOverCapGlobResults: false } },
    {
      pkg: process.platform === "win32" ? "@deepseek-ai/dsh-tool-pwsh" : "@deepseek-ai/dsh-tool-bash",
      config: {}
    },
    { pkg: "@deepseek-ai/dsh-tool-web", config: { fetch: true, searchTimeoutMs: 6e4 } }
  ];
}
function disposeHandle(handle) {
  if (!handle) return;
  if (typeof handle === "function") {
    handle();
  } else if (typeof handle.dispose === "function") {
    handle.dispose();
  }
}
function mountPresetToolsForController(ctx, controller) {
  const toolOpts = controller.getToolOptions?.() ?? { prefix: "dshgo__" };
  const toolBus = new ReliableToolBus(ctx, controller, toolOpts);
  const scopedSkills = mountScopedPhoneSkills(ctx, {
    isAuthorized: (dev) => controller.isAuthorized(dev),
    getPhoneSkills: (dev) => controller.getPhoneSkills?.(dev) ?? [],
    ...typeof controller.getAllDeviceSkills === "function" ? { getAllDeviceSkills: () => controller.getAllDeviceSkills() } : {},
    getPhoneSkillDocument: (skillName, dev) => controller.getPhoneSkillDocument?.(skillName, dev) ?? Promise.resolve(null),
    readPhoneSkillResource: (skillName, relPath, dev) => {
      if (typeof controller.readPhoneSkillResource === "function") {
        return controller.readPhoneSkillResource(skillName, relPath, dev);
      }
      return Promise.reject(new Error("readPhoneSkillResource is unavailable"));
    },
    on: (ev, fn) => controller.on(ev, fn),
    off: (ev, fn) => controller.off(ev, fn)
  });
  let disposed = false;
  let lastToolSig = "";
  let lastPromptKey = "";
  let mountedScope = null;
  let syncSeq = 0;
  let collabHandles = [];
  const emitToolsChange = () => {
    try {
      ctx.root?.emit?.("tools/change");
    } catch {
    }
    try {
      ctx.emit?.("tools/change");
    } catch {
    }
  };
  const disposeCollaboration = () => {
    if (collabHandles.length === 0) return;
    for (const h of collabHandles) {
      try {
        disposeHandle(h);
      } catch {
      }
    }
    collabHandles = [];
    emitToolsChange();
  };
  const syncPhoneTools = () => {
    if (disposed) return;
    const supState = controller.getSupervisorState();
    const buckets = typeof controller.getAllDeviceTools === "function" ? controller.getAllDeviceTools() : [{ deviceId: "__active__", deviceName: "\u624B\u673A", deviceSlug: "phone", tools: supState === "ready" ? controller.getPhoneTools() : [] }];
    const hasAnyReady = buckets.some((b) => b.tools.length > 0) || supState === "ready";
    const totalTools = buckets.reduce((acc, b) => acc + b.tools.length, 0);
    const skillsCount = controller.getPhoneSkills?.().length ?? 0;
    const summary = controller.getStateSummary();
    const deviceName = typeof summary?.deviceName === "string" ? summary.deviceName : "";
    const promptKey = `${supState}:${buckets.map((b) => b.deviceId).join(",")}:${controller.getToolScope()}:${controller.getControlMode()}:${totalTools}:${skillsCount}:${deviceName}`;
    if (!hasAnyReady && (supState === "unpaired" || supState === "revoked")) {
      if (lastToolSig !== "CLEARED") {
        lastToolSig = "CLEARED";
        toolBus.clearDynamicTools();
        emitToolsChange();
      }
      if (promptKey !== lastPromptKey) {
        lastPromptKey = promptKey;
        toolBus.refreshSystemPrompt();
      }
      return;
    }
    if (!hasAnyReady && (supState === "connecting" || supState === "disconnected")) {
      if (promptKey !== lastPromptKey) {
        lastPromptKey = promptKey;
        toolBus.refreshSystemPrompt();
      }
      return;
    }
    const sig = `READY:${buckets.map((b) => `${b.deviceId}[${b.deviceSlug}]:${b.tools.map((t) => `${t.name}:${t.description}`).join(",")}`).join("|")}`;
    if (sig !== lastToolSig) {
      lastToolSig = sig;
      lastPromptKey = promptKey;
      toolBus.syncPhoneTools(buckets);
      emitToolsChange();
    } else if (promptKey !== lastPromptKey) {
      lastPromptKey = promptKey;
      toolBus.refreshSystemPrompt();
    }
  };
  const syncCollaboration = async () => {
    if (disposed) return;
    const desired = controller.getToolScope();
    if (desired === mountedScope) return;
    const mySeq = ++syncSeq;
    if (desired === "phone-only") {
      mountedScope = "phone-only";
      disposeCollaboration();
      return;
    }
    mountedScope = "collaborate";
    const loader = ctx.loader ?? ctx.get?.("loader");
    if (!loader || typeof loader.import !== "function" || typeof ctx.plugin !== "function") {
      return;
    }
    const loaded = [];
    for (const spec of getCollaborationPlugins()) {
      try {
        const mod = await loader.import(spec.pkg);
        if (disposed || mySeq !== syncSeq || controller.getToolScope() !== "collaborate") {
          return;
        }
        const plugin = mod?.default ?? mod;
        if (plugin) loaded.push({ plugin, config: spec.config });
      } catch (err) {
        ctx.logger?.warn?.(`dsh-go-preset-tools: unable to import ${spec.pkg}:`, err);
      }
    }
    if (disposed || mySeq !== syncSeq || controller.getToolScope() !== "collaborate") {
      return;
    }
    disposeCollaboration();
    for (const item of loaded) {
      try {
        const handle = ctx.plugin(item.plugin, item.config);
        if (handle) collabHandles.push(handle);
      } catch (err) {
        ctx.logger?.warn?.("dsh-go-preset-tools: unable to mount collaboration plugin:", err);
      }
    }
    emitToolsChange();
  };
  let syncChain = Promise.resolve();
  const enqueueSync = () => {
    syncChain = syncChain.then(async () => {
      syncPhoneTools();
      await syncCollaboration();
    });
    return syncChain;
  };
  const onSyncEvent = () => {
    void enqueueSync();
  };
  toolBus.attach(() => {
    lastToolSig = "";
    void enqueueSync();
  });
  controller.on("tool-scope-change", onSyncEvent);
  controller.on("tools-updated", onSyncEvent);
  controller.on("skills-updated", onSyncEvent);
  controller.on("state", onSyncEvent);
  void enqueueSync();
  const dispose = () => {
    disposed = true;
    syncSeq++;
    controller.off("tool-scope-change", onSyncEvent);
    controller.off("tools-updated", onSyncEvent);
    controller.off("skills-updated", onSyncEvent);
    controller.off("state", onSyncEvent);
    scopedSkills.dispose();
    disposeCollaboration();
    toolBus.dispose();
  };
  ctx.effect?.(() => dispose, "dsh-go-preset-tools: scoped tool bus");
  return { registrar: toolBus, toolBus, syncNow: enqueueSync, dispose };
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
    const handle = mountPresetToolsForController(scopedCtx, controller);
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
  }, "dsh-go-preset-tools: root");
}
var preset_tools_default = { name, apply };
export {
  apply,
  preset_tools_default as default,
  mountPresetToolsForController,
  name
};
