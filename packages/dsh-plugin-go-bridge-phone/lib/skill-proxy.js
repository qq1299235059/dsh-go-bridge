import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, extname, join, posix, resolve, sep } from "node:path";

const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALLOWED_RESOURCE_EXTS = new Set([".md", ".markdown", ".txt", ".json", ".yml", ".yaml"]);
const MAX_RESOURCE_FILES = 80;
const MAX_RESOURCE_BYTES = 256 * 1024;

function defaultResolveHostPath(p) {
  try {
    const direct = globalThis[Symbol.for("dsh.go.direct")];
    if (direct && typeof direct.toHost === "function") {
      return direct.toHost(p);
    }
  } catch {
    // Ignore outside Android dsh-Go runtime.
  }
  return p;
}

function parseSimpleFrontmatter(raw) {
  const normalized = String(raw || "").replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { meta: {}, body: normalized.trim() };
  }
  const end = normalized.indexOf("\n---\n", 4);
  if (end < 0) {
    return { meta: {}, body: normalized.trim() };
  }
  const header = normalized.slice(4, end);
  const body = normalized.slice(end + 5).trim();
  const meta = {};
  for (const line of header.split("\n")) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, "");
    if (key && val) meta[key] = val;
  }
  return { meta, body };
}

function listDirectoryDocs(baseDir, maxDepth = 2) {
  if (!baseDir || !existsSync(baseDir)) return [];
  const results = [];
  const walk = (dir, relPrefix, depth) => {
    if (depth > maxDepth || results.length >= MAX_RESOURCE_FILES) return;
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (results.length >= MAX_RESOURCE_FILES) break;
      if (ent.name.startsWith(".") || ent.name === "node_modules") continue;
      const full = join(dir, ent.name);
      const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        walk(full, rel, depth + 1);
      } else if (ent.isFile()) {
        if (ent.name.toLowerCase() === "skill.md") continue;
        if (ALLOWED_RESOURCE_EXTS.has(extname(ent.name).toLowerCase())) {
          results.push(rel);
        }
      }
    }
  };
  walk(baseDir, "", 0);
  results.sort();
  return results;
}

function resolveSkillDirFromSummary(summary, resolveHostPath) {
  const rb = summary?.resourceBase;
  if (rb && rb.kind === "directory" && typeof rb.path === "string" && rb.path) {
    const hostDir = resolveHostPath(rb.path);
    if (existsSync(hostDir)) return hostDir;
    if (existsSync(rb.path)) return rb.path;
  }
  if (typeof summary?.path === "string" && summary.path) {
    const candidate = dirname(summary.path);
    const hostDir = resolveHostPath(candidate);
    if (existsSync(hostDir)) return hostDir;
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function normalizeRelativeResourcePath(rawPath) {
  if (typeof rawPath !== "string") return null;
  const cleaned = rawPath.replace(/\\/g, "/").trim().replace(/^\.\/+/, "");
  if (!cleaned || cleaned.startsWith("/") || cleaned.includes("\0")) return null;
  const norm = posix.normalize(cleaned);
  if (!norm || norm === "." || norm === ".." || norm.startsWith("../") || norm.includes("/../")) {
    return null;
  }
  return norm;
}

/**
 * Exposes phone `dsh-Go` skills and their companion reference docs (e.g. `dsh-go-guide`,
 * `zh-04-phone-control.md`, user-approved `phone-*` skills) over the bridge so PC's
 * scoped `DSH Go` preset has complete operating manuals and skills.
 */
export class PhoneSkillProxy {
  constructor(ctx, options = {}) {
    this.ctx = ctx;
    this.rev = 1;
    this.onSkillsChanged = typeof options.onSkillsChanged === "function" ? options.onSkillsChanged : null;
    this.resolveHostPath = typeof options.resolveHostPath === "function" ? options.resolveHostPath : defaultResolveHostPath;
    this.extraSkillRoots = Array.isArray(options.extraSkillRoots) ? options.extraSkillRoots : null;
    /** name -> absolute host dir */
    this.skillDirs = new Map();
  }

  bumpRevision() {
    this.rev += 1;
    this.onSkillsChanged?.(String(this.rev));
  }

  getSkillsService() {
    try {
      return this.ctx?.get?.("skills");
    } catch {
      return undefined;
    }
  }

  getCandidateFilesystemRoots() {
    if (this.extraSkillRoots) return this.extraSkillRoots;
    const rawRoots = [
      "/opt/dsh-app/skills",
      "/var/lib/dsh-app/skills",
      "/root/.dsh/skills",
    ];
    const resolved = [];
    for (const r of rawRoots) {
      const host = this.resolveHostPath(r);
      if (existsSync(host)) resolved.push(host);
    }
    return resolved;
  }

  scanFilesystemSkills() {
    const out = new Map();
    for (const rootDir of this.getCandidateFilesystemRoots()) {
      let entries = [];
      try {
        entries = readdirSync(rootDir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const ent of entries) {
        if (!ent.isDirectory() || !SKILL_NAME_RE.test(ent.name)) continue;
        if (out.has(ent.name)) continue;
        const skillDir = join(rootDir, ent.name);
        const skillMd = join(skillDir, "SKILL.md");
        if (!existsSync(skillMd)) continue;
        try {
          const raw = readFileSync(skillMd, "utf8");
          const { meta, body } = parseSimpleFrontmatter(raw);
          const name = typeof meta.name === "string" && SKILL_NAME_RE.test(meta.name) ? meta.name : ent.name;
          const description = meta.description || `Phone dsh-Go skill: ${name}`;
          const whenToUse = meta["when-to-use"] || meta.whenToUse || undefined;
          const resourceFiles = listDirectoryDocs(skillDir);
          out.set(name, {
            summary: {
              name,
              description,
              ...(whenToUse ? { whenToUse } : {}),
              source: "dsh-go-phone",
              provider: "dsh-go-fs",
              invocation: { modelInvocable: true, userInvocable: true },
              ...(resourceFiles.length > 0 ? { resourceFiles } : {}),
            },
            content: body,
            dir: skillDir,
          });
        } catch {
          // Skip unreadable skill file.
        }
      }
    }
    return out;
  }

  async listSkillsPayload() {
    const byName = new Map();
    const skillsSvc = this.getSkillsService();

    if (skillsSvc && typeof skillsSvc.list === "function") {
      try {
        const listed = await skillsSvc.list();
        if (Array.isArray(listed)) {
          for (const s of listed) {
            if (!s || typeof s.name !== "string" || !SKILL_NAME_RE.test(s.name)) continue;
            if (typeof s.description !== "string" || !s.description) continue;
            const dir = resolveSkillDirFromSummary(s, this.resolveHostPath);
            if (dir) this.skillDirs.set(s.name, dir);
            const resourceFiles = dir ? listDirectoryDocs(dir) : [];
            const inv = s.invocation && typeof s.invocation === "object"
              ? {
                  modelInvocable: Boolean(s.invocation.modelInvocable),
                  userInvocable: Boolean(s.invocation.userInvocable),
                }
              : { modelInvocable: true, userInvocable: true };
            // Skip quarantined / completely non-invocable entries
            if (!inv.modelInvocable && !inv.userInvocable) continue;
            byName.set(s.name, {
              name: s.name,
              description: s.description,
              ...(typeof s.whenToUse === "string" && s.whenToUse ? { whenToUse: s.whenToUse } : {}),
              source: typeof s.source === "string" ? s.source : "dsh-go-phone",
              provider: typeof s.provider === "string" ? s.provider : "dsh-go-phone",
              invocation: inv,
              ...(resourceFiles.length > 0 ? { resourceFiles } : {}),
            });
          }
        }
      } catch {
        // Fall through to filesystem fallback.
      }
    }

    // Merge filesystem skills that may not be registered in global skills service
    const fsSkills = this.scanFilesystemSkills();
    for (const [name, entry] of fsSkills.entries()) {
      if (entry.dir && !this.skillDirs.has(name)) {
        this.skillDirs.set(name, entry.dir);
      }
      if (!byName.has(name)) {
        byName.set(name, entry.summary);
      } else if (entry.summary.resourceFiles?.length && !byName.get(name).resourceFiles?.length) {
        byName.get(name).resourceFiles = entry.summary.resourceFiles;
      }
    }

    const skills = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
    return {
      rev: String(this.rev),
      skills,
    };
  }

  async getSkillDocument(name) {
    if (typeof name !== "string" || !SKILL_NAME_RE.test(name)) return null;
    const skillsSvc = this.getSkillsService();

    if (skillsSvc && typeof skillsSvc.get === "function") {
      try {
        const def = await skillsSvc.get(name);
        if (def && typeof def.content === "string") {
          const dir = resolveSkillDirFromSummary(def, this.resolveHostPath) ?? this.skillDirs.get(name) ?? null;
          if (dir) this.skillDirs.set(name, dir);
          const resourceFiles = dir ? listDirectoryDocs(dir) : [];
          return {
            name: def.name,
            description: def.description,
            ...(typeof def.whenToUse === "string" && def.whenToUse ? { whenToUse: def.whenToUse } : {}),
            source: typeof def.source === "string" ? def.source : "dsh-go-phone",
            provider: typeof def.provider === "string" ? def.provider : "dsh-go-phone",
            invocation:
              def.invocation && typeof def.invocation === "object"
                ? {
                    modelInvocable: Boolean(def.invocation.modelInvocable),
                    userInvocable: Boolean(def.invocation.userInvocable),
                  }
                : { modelInvocable: true, userInvocable: true },
            content: def.content,
            ...(resourceFiles.length > 0 ? { resourceFiles } : {}),
          };
        }
      } catch {
        // Fall through to filesystem lookup.
      }
    }

    const fsSkills = this.scanFilesystemSkills();
    const hit = fsSkills.get(name);
    if (!hit) return null;
    this.skillDirs.set(name, hit.dir);
    return {
      ...hit.summary,
      content: hit.content,
    };
  }

  async readSkillResource(skillName, rawRelPath) {
    if (typeof skillName !== "string" || !SKILL_NAME_RE.test(skillName)) {
      return { ok: false, status: 400, code: "invalid_skill_name", message: "无效的 skill 名称" };
    }
    const relPath = normalizeRelativeResourcePath(rawRelPath);
    if (!relPath) {
      return { ok: false, status: 400, code: "invalid_resource_path", message: "无效的文档相对路径" };
    }

    let skillDir = this.skillDirs.get(skillName) || null;
    if (!skillDir) {
      await this.listSkillsPayload();
      skillDir = this.skillDirs.get(skillName) || null;
    }
    if (!skillDir || !existsSync(skillDir)) {
      return { ok: false, status: 404, code: "skill_dir_not_found", message: `未找到 skill "${skillName}" 的附带文档目录` };
    }

    const realBase = realpathSync(skillDir);
    const candidate = resolve(realBase, relPath);
    if (!existsSync(candidate)) {
      return { ok: false, status: 404, code: "resource_not_found", message: `未找到文档：${skillName}/${relPath}` };
    }

    const realTarget = realpathSync(candidate);
    if (realTarget !== realBase && !realTarget.startsWith(realBase + sep)) {
      return { ok: false, status: 403, code: "path_traversal_denied", message: "拒绝越界路径访问" };
    }

    const st = statSync(realTarget);
    if (!st.isFile()) {
      return { ok: false, status: 400, code: "not_a_file", message: "目标不是可读文件" };
    }

    const buf = readFileSync(realTarget);
    const truncated = buf.byteLength > MAX_RESOURCE_BYTES;
    const content = (truncated ? buf.subarray(0, MAX_RESOURCE_BYTES) : buf).toString("utf8");

    return {
      ok: true,
      skillName,
      path: relPath,
      content,
      truncated,
    };
  }
}
