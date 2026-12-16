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
const VALID_ROLES = new Set([
    "coder",
    "architect",
    "debugger",
    "refactorer",
    "tester",
    "reviewer",
    "security",
    "researcher",
    "planner",
    "improver",
]);
function normalizeRole(raw) {
    const r = String(raw || "coder").trim().toLowerCase();
    return VALID_ROLES.has(r) ? r : "coder";
}
const SESSIONS_KEY = "fondpeace.sessions.v1";
const ACTIVE_SESSION_KEY = "fondpeace.activeSessionId.v1";
const LEGACY_SESSIONS_KEY = "hellogemini.sessions.v1";
const LEGACY_ACTIVE_SESSION_KEY = "hellogemini.activeSessionId.v1";
const MAX_SESSIONS = 20;
const MAX_ITEMS = 150;
const MAX_HISTORY_TURNS = 40;
function makeSession(mode, provider, model, role = "coder") {
    const now = Date.now();
    return {
        id: `s-${now.toString(36)}-${crypto.randomBytes(3).toString("hex")}`,
        title: "New Chat",
        createdAt: now,
        updatedAt: now,
        mode,
        role,
        provider,
        model,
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
    return {
        id: String(raw.id || makeSession("agent", "lmstudio", "auto").id),
        title: String(raw.title || "Saved Chat"),
        createdAt: Number(raw.createdAt || Date.now()),
        updatedAt: Number(raw.updatedAt || Date.now()),
        mode: raw.mode === "plan" || raw.mode === "ask" ? raw.mode : "agent",
        role: normalizeRole(raw.role),
        provider: String(raw.provider || "lmstudio"),
        model: String(raw.model || "auto"),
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
    constructor(storage, defaultProvider, defaultMode) {
        this.storage = storage;
        const rawPrimary = this.storage.get(SESSIONS_KEY);
        const rawList = Array.isArray(rawPrimary) && rawPrimary.length > 0
            ? rawPrimary
            : this.storage.get(LEGACY_SESSIONS_KEY, []);
        this.sessions = Array.isArray(rawList) ? rawList.map(sanitizeLoadedSession) : [];
        const savedActive = this.storage.get(ACTIVE_SESSION_KEY) || this.storage.get(LEGACY_ACTIVE_SESSION_KEY, "");
        const match = this.sessions.find((s) => s.id === savedActive);
        if (match) {
            this.activeId = match.id;
        }
        else if (this.sessions.length > 0) {
            this.activeId = this.sessions[0].id;
        }
        else {
            const fresh = makeSession(defaultMode, defaultProvider, "auto");
            this.sessions = [fresh];
            this.activeId = fresh.id;
        }
    }
    getActiveSession() {
        let found = this.sessions.find((s) => s.id === this.activeId);
        if (!found) {
            found = makeSession("agent", "lmstudio", "auto");
            this.sessions.unshift(found);
            this.activeId = found.id;
        }
        return found;
    }
    listSummaries() {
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
            turnCount: s.items.filter((i) => i.kind === "message" && i.role === "user").length,
            active: s.id === this.activeId,
        }));
    }
    recordUserPrompt(text, mode, provider, model, role) {
        const s = this.getActiveSession();
        const isFirst = s.items.every((i) => i.kind !== "message" || i.role !== "user");
        if (isFirst) {
            s.title = text.replace(/\s+/g, " ").trim().slice(0, 58) || "Chat";
        }
        s.mode = mode;
        if (role)
            s.role = normalizeRole(role);
        s.provider = provider;
        s.model = model;
        s.updatedAt = Date.now();
        s.items.push({ kind: "message", role: "user", text });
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
        const fresh = makeSession(mode, provider, model, role);
        this.sessions.unshift(fresh);
        if (this.sessions.length > MAX_SESSIONS) {
            this.sessions = this.sessions.slice(0, MAX_SESSIONS);
        }
        this.activeId = fresh.id;
        void this.persist();
        return fresh;
    }
    selectSession(id) {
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
                const fresh = makeSession(fallbackMode, fallbackProvider, "auto");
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
        const toStore = this.sessions.filter((s) => s.items.length > 0 || s.id === this.activeId).slice(0, MAX_SESSIONS);
        await this.storage.update(SESSIONS_KEY, toStore);
        await this.storage.update(ACTIVE_SESSION_KEY, this.activeId);
    }
}
exports.SessionStore = SessionStore;
