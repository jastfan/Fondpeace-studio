"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionStore = void 0;
exports.normalizeRole = normalizeRole;
const crypto = __importStar(require("node:crypto"));
const fs = __importStar(require("node:fs"));
const os = __importStar(require("node:os"));
const path = __importStar(require("node:path"));
const VALID_ROLES = new Set([
    "manager",
    "assistant",
    "github_scout",
    "coder",
    "cross_folder",
    "scraper",
    "architect",
    "debugger",
    "refactorer",
    "ui_designer",
    "tester",
    "reviewer",
    "security",
    "researcher",
    "planner",
    "docs",
    "improver",
]);
function normalizeRole(raw) {
    const r = String(raw || "coder").trim().toLowerCase();
    if (VALID_ROLES.has(r))
        return r;
    if (/^[a-z0-9_-]{2,40}$/.test(r))
        return r;
    return "coder";
}
const SESSIONS_KEY = "fondpeace.globalSessions.v2";
const ACTIVE_SESSION_KEY = "fondpeace.globalActiveSessionId.v2";
const LEGACY_SESSIONS_KEY = "fondpeace.sessions.v1";
const LEGACY_HG_SESSIONS_KEY = "hellogemini.sessions.v1";
const LEGACY_ACTIVE_SESSION_KEY = "fondpeace.activeSessionId.v1";
const MAX_SESSIONS = 80;
const MAX_ITEMS = 250;
const MAX_HISTORY_TURNS = 50;
function globalSessionsFilePath() {
    const dir = path.join(os.homedir(), ".fondpeace");
    return path.join(dir, "sessions.json");
}
function makeSession(mode, provider, model, role = "coder", workspacePath = "") {
    const now = Date.now();
    const wsPath = workspacePath ? path.resolve(workspacePath) : "";
    return {
        id: `s-${now.toString(36)}-${crypto.randomBytes(3).toString("hex")}`,
        title: "New Chat",
        createdAt: now,
        updatedAt: now,
        mode,
        role,
        provider,
        model,
        workspacePath: wsPath || undefined,
        workspaceName: wsPath ? path.basename(wsPath) : undefined,
        items: [],
        sidecarHistory: [],
    };
}
function sanitizeLoadedSession(raw) {
    const items = Array.isArray(raw.items) ? raw.items.map((it) => {
        if (it.kind === "tool" && it.toolStatus === "running") {
            return { ...it, toolStatus: "cancelled", result: "Interrupted before completion" };
        }
        if (it.kind === "card" && it.card && (it.card.status === "pending" || it.card.status === "running")) {
            return {
                ...it,
                card: {
                    ...it.card,
                    status: "rejected",
                    output: it.card.output || "Interrupted before approval completed",
                },
            };
        }
        return it;
    }) : [];
    const wsPath = raw.workspacePath ? String(raw.workspacePath) : undefined;
    return {
        id: String(raw.id || makeSession("agent", "lmstudio", "auto").id),
        title: String(raw.title || "Saved Chat"),
        createdAt: Number(raw.createdAt || Date.now()),
        updatedAt: Number(raw.updatedAt || Date.now()),
        mode: raw.mode === "plan" || raw.mode === "ask" ? raw.mode : "agent",
        role: normalizeRole(raw.role),
        provider: String(raw.provider || "lmstudio"),
        model: String(raw.model || "auto"),
        workspacePath: wsPath,
        workspaceName: raw.workspaceName ? String(raw.workspaceName) : (wsPath ? path.basename(wsPath) : undefined),
        items: items.slice(-MAX_ITEMS),
        sidecarHistory: Array.isArray(raw.sidecarHistory)
            ? raw.sidecarHistory.filter((x) => typeof x === "string").slice(-MAX_HISTORY_TURNS)
            : [],
    };
}
class SessionStore {
    storage;
    sessions;
    activeId;
    currentWorkspacePath;
    constructor(storage, defaultProvider, defaultMode, legacyWorkspaceStorage, workspacePath = "") {
        this.storage = storage;
        this.currentWorkspacePath = workspacePath ? path.resolve(workspacePath) : "";
        const diskList = this.readDiskSessions();
        const globalV2 = this.storage.get(SESSIONS_KEY, []);
        const globalLegacy = this.storage.get(LEGACY_SESSIONS_KEY, []);
        const wsLegacy1 = legacyWorkspaceStorage?.get(LEGACY_SESSIONS_KEY, []) || [];
        const wsLegacy2 = legacyWorkspaceStorage?.get(LEGACY_HG_SESSIONS_KEY, []) || [];
        this.sessions = this.mergeSessionLists([...diskList, ...globalV2, ...globalLegacy, ...wsLegacy1, ...wsLegacy2]);
        const savedActive = this.storage.get(ACTIVE_SESSION_KEY) ||
            this.storage.get(LEGACY_ACTIVE_SESSION_KEY) ||
            legacyWorkspaceStorage?.get(LEGACY_ACTIVE_SESSION_KEY, "") ||
            "";
        const match = this.sessions.find((s) => s.id === savedActive);
        if (match) {
            this.activeId = match.id;
        }
        else if (this.sessions.length > 0) {
            this.activeId = this.sessions[0].id;
        }
        else {
            const fresh = makeSession(defaultMode, defaultProvider, "auto", "coder", this.currentWorkspacePath);
            this.sessions = [fresh];
            this.activeId = fresh.id;
        }
        if (wsLegacy1.length > 0 || wsLegacy2.length > 0 || globalLegacy.length > 0) {
            void this.persist();
        }
    }
    readDiskSessions() {
        try {
            const fp = globalSessionsFilePath();
            if (!fs.existsSync(fp))
                return [];
            const raw = JSON.parse(fs.readFileSync(fp, "utf8"));
            return Array.isArray(raw) ? raw.map(sanitizeLoadedSession) : [];
        }
        catch {
            return [];
        }
    }
    mergeSessionLists(list) {
        const byId = new Map();
        for (const raw of list) {
            if (!raw || typeof raw !== "object")
                continue;
            const clean = sanitizeLoadedSession(raw);
            const prev = byId.get(clean.id);
            if (!prev || clean.updatedAt >= prev.updatedAt) {
                if (prev && clean.items.length < prev.items.length) {
                    byId.set(clean.id, prev);
                }
                else {
                    byId.set(clean.id, clean);
                }
            }
        }
        return Array.from(byId.values())
            .filter((s) => s.items.length > 0)
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .slice(0, MAX_SESSIONS);
    }
    syncFromDisk() {
        const disk = this.readDiskSessions();
        if (!disk.length)
            return;
        const active = this.sessions.find((s) => s.id === this.activeId);
        const merged = this.mergeSessionLists([...this.sessions, ...disk]);
        if (active && active.items.length === 0 && !merged.some((s) => s.id === active.id)) {
            merged.unshift(active);
        }
        this.sessions = merged.slice(0, MAX_SESSIONS);
    }
    setCurrentWorkspacePath(wsPath) {
        this.currentWorkspacePath = wsPath ? path.resolve(wsPath) : "";
    }
    getKnownWorkspacePaths() {
        const seen = new Set();
        for (const s of this.sessions) {
            if (s.workspacePath && fs.existsSync(s.workspacePath)) {
                seen.add(s.workspacePath);
            }
        }
        return Array.from(seen);
    }
    getActiveSession() {
        let found = this.sessions.find((s) => s.id === this.activeId);
        if (!found) {
            found = makeSession("agent", "lmstudio", "auto", "coder", this.currentWorkspacePath);
            this.sessions.unshift(found);
            this.activeId = found.id;
        }
        return found;
    }
    listSummaries() {
        this.syncFromDisk();
        return this.sessions
            .filter((s) => s.items.length > 0 || s.id === this.activeId)
            .slice()
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .map((s) => ({
            id: s.id,
            title: s.title,
            updatedAt: s.updatedAt,
            mode: s.mode,
            role: normalizeRole(s.role),
            workspacePath: s.workspacePath,
            workspaceName: s.workspaceName || (s.workspacePath ? path.basename(s.workspacePath) : undefined),
            turnCount: s.items.filter((i) => i.kind === "message" && i.role === "user").length,
            active: s.id === this.activeId,
        }));
    }
    recordUserPrompt(text, mode, provider, model, role, displayTitle, pastedBlocks, displayText) {
        const s = this.getActiveSession();
        const isFirst = s.items.every((i) => i.kind !== "message" || i.role !== "user");
        const rawTitleSrc = (displayTitle || text).replace(/\s+/g, " ").trim();
        if (isFirst) {
            s.title = rawTitleSrc.slice(0, 62) || "Chat";
        }
        s.mode = mode;
        if (role)
            s.role = normalizeRole(role);
        s.provider = provider;
        s.model = model;
        if (this.currentWorkspacePath && !s.workspacePath) {
            s.workspacePath = this.currentWorkspacePath;
            s.workspaceName = path.basename(this.currentWorkspacePath);
        }
        s.updatedAt = Date.now();
        s.items.push({
            kind: "message",
            role: "user",
            text: displayText ?? text,
            pastedBlocks: pastedBlocks && pastedBlocks.length ? pastedBlocks : undefined,
        });
        s.sidecarHistory.push(`USER: ${text}`);
        this.trimSession(s);
        void this.persist();
    }
    recordToolStep(action, target, batch) {
        const s = this.getActiveSession();
        s.updatedAt = Date.now();
        s.items.push({
            kind: "tool",
            action,
            target,
            batch,
            toolStatus: "running",
            result: "",
        });
        this.trimSession(s);
        void this.persist();
    }
    recordToolResult(action, resultText) {
        const s = this.getActiveSession();
        s.updatedAt = Date.now();
        const norm = String(resultText || "");
        const status = norm.startsWith("Cancelled:") || norm === "user ne mana kiya"
            ? "cancelled"
            : norm.startsWith("ERROR:")
                ? "error"
                : "ok";
        let idx = -1;
        for (let i = s.items.length - 1; i >= 0; i--) {
            const it = s.items[i];
            if (it.kind === "tool" && it.toolStatus === "running" && (!action || it.action === action)) {
                idx = i;
                break;
            }
        }
        if (idx === -1) {
            for (let i = s.items.length - 1; i >= 0; i--) {
                if (s.items[i].kind === "tool" && s.items[i].toolStatus === "running") {
                    idx = i;
                    break;
                }
            }
        }
        if (idx !== -1) {
            s.items[idx] = {
                ...s.items[idx],
                toolStatus: status,
                result: norm.slice(0, 3000),
            };
            void this.persist();
        }
    }
    recordPlan(goal, steps, files) {
        const s = this.getActiveSession();
        s.updatedAt = Date.now();
        s.items.push({ kind: "plan", goal, steps, files });
        this.trimSession(s);
        void this.persist();
    }
    upsertCard(card) {
        const s = this.getActiveSession();
        s.updatedAt = Date.now();
        const idx = s.items.findIndex((it) => it.kind === "card" && it.id === card.id);
        const clonedCard = { ...card };
        if (idx !== -1) {
            s.items[idx] = { kind: "card", id: card.id, card: clonedCard };
        }
        else {
            s.items.push({ kind: "card", id: card.id, card: clonedCard });
            this.trimSession(s);
        }
        void this.persist();
    }
    recordAssistantDone(text, meta) {
        const s = this.getActiveSession();
        s.updatedAt = Date.now();
        if (text) {
            s.items.push({ kind: "message", role: "assistant", text, meta });
            s.sidecarHistory.push(`ASSISTANT: ${text.slice(0, 4000)}`);
        }
        this.trimSession(s);
        void this.persist();
    }
    recordError(text) {
        const s = this.getActiveSession();
        s.updatedAt = Date.now();
        for (const it of s.items) {
            if (it.kind === "tool" && it.toolStatus === "running") {
                it.toolStatus = "error";
            }
        }
        s.items.push({ kind: "message", role: "error", text });
        if (s.sidecarHistory.length > 0 && s.sidecarHistory[s.sidecarHistory.length - 1].startsWith("USER: ")) {
            s.sidecarHistory.pop();
        }
        this.trimSession(s);
        void this.persist();
    }
    startNewSession(mode, provider, model, role = "coder") {
        this.sessions = this.sessions.filter((s) => s.items.length > 0);
        const fresh = makeSession(mode, provider, model, role, this.currentWorkspacePath);
        this.sessions.unshift(fresh);
        if (this.sessions.length > MAX_SESSIONS) {
            this.sessions = this.sessions.slice(0, MAX_SESSIONS);
        }
        this.activeId = fresh.id;
        void this.persist();
        return fresh;
    }
    selectSession(id) {
        this.syncFromDisk();
        const target = this.sessions.find((s) => s.id === id);
        if (!target)
            return undefined;
        this.sessions = this.sessions.filter((s) => s.id === id || s.items.length > 0);
        this.activeId = target.id;
        void this.persist();
        return target;
    }
    deleteSession(id, fallbackMode, fallbackProvider) {
        this.sessions = this.sessions.filter((s) => s.id !== id);
        if (this.activeId === id || !this.sessions.some((s) => s.id === this.activeId)) {
            if (this.sessions.length > 0) {
                this.activeId = this.sessions[0].id;
            }
            else {
                const fresh = makeSession(fallbackMode, fallbackProvider, "auto", "coder", this.currentWorkspacePath);
                this.sessions = [fresh];
                this.activeId = fresh.id;
            }
        }
        void this.persist();
        return this.getActiveSession();
    }
    updateActivePreferences(mode, provider, model, role) {
        const s = this.getActiveSession();
        s.mode = mode;
        if (role)
            s.role = normalizeRole(role);
        s.provider = provider;
        s.model = model;
        void this.persist();
    }
    trimSession(s) {
        if (s.items.length > MAX_ITEMS) {
            s.items = s.items.slice(-MAX_ITEMS);
        }
        if (s.sidecarHistory.length > MAX_HISTORY_TURNS) {
            s.sidecarHistory = s.sidecarHistory.slice(-MAX_HISTORY_TURNS);
        }
    }
    async persist() {
        const disk = this.readDiskSessions();
        const toStore = this.mergeSessionLists([...this.sessions, ...disk]).slice(0, MAX_SESSIONS);
        const activeObj = this.sessions.find((s) => s.id === this.activeId);
        const stateList = activeObj && activeObj.items.length === 0 ? [activeObj, ...toStore].slice(0, MAX_SESSIONS) : toStore;
        try {
            const fp = globalSessionsFilePath();
            fs.mkdirSync(path.dirname(fp), { recursive: true });
            fs.writeFileSync(fp, JSON.stringify(toStore), "utf8");
        }
        catch {
            // Ignore disk write issues cleanly
        }
        await this.storage.update(SESSIONS_KEY, stateList);
        await this.storage.update(ACTIVE_SESSION_KEY, this.activeId);
    }
}
exports.SessionStore = SessionStore;
