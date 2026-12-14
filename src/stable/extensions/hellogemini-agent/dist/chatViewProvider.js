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
exports.ChatViewProvider = void 0;
const crypto = __importStar(require("node:crypto"));
const vscode = __importStar(require("vscode"));
const chatWebviewHtml_1 = require("./chatWebviewHtml");
const sessionStore_1 = require("./sessionStore");
class ChatViewProvider {
    secretManager;
    sidecar;
    toolHost;
    diffManager;
    static viewId = "hellogemini.chatView";
    view;
    selectedProvider;
    selectedModel = "auto";
    selectedMode;
    selectedRole;
    store;
    constructor(context, secretManager, sidecar, toolHost, diffManager) {
        this.secretManager = secretManager;
        this.sidecar = sidecar;
        this.toolHost = toolHost;
        this.diffManager = diffManager;
        const cfg = vscode.workspace.getConfiguration("hellogemini");
        this.selectedProvider = cfg.get("defaultProvider", "lmstudio") || "lmstudio";
        const m = cfg.get("defaultMode", "agent");
        this.selectedMode = m === "plan" || m === "ask" ? m : "agent";
        this.selectedRole = (0, sessionStore_1.normalizeRole)(cfg.get("defaultRole", "coder"));
        this.store = new sessionStore_1.SessionStore(context.workspaceState, this.selectedProvider, this.selectedMode);
        const active = this.store.getActiveSession();
        if (active.items.length > 0) {
            this.selectedProvider = active.provider || this.selectedProvider;
            this.selectedModel = active.model || this.selectedModel;
            this.selectedMode = active.mode || this.selectedMode;
            this.selectedRole = (0, sessionStore_1.normalizeRole)(active.role || this.selectedRole);
        }
        this.sidecar.onSseEvent((evt) => {
            if (evt.type === "vscode_tool_request") {
                const d = evt.data || {};
                const cid = String(d.id || "");
                const kind = String(d.kind || "");
                const args = (d.args && typeof d.args === "object" ? d.args : {});
                if (cid && kind) {
                    void this.toolHost.handleToolRequest(cid, kind, args);
                }
                return;
            }
            this.recordSseEvent(evt.type, evt.data || {});
            this.post({ type: "sse", event: evt });
        });
        this.sidecar.onStatusChanged((st) => {
            if (st.status === "offline" || st.status === "error") {
                this.toolHost.cancelAllPending();
            }
            else if (st.status === "ready") {
                void this.syncSidecarHistory();
            }
            this.post({ type: "status", ...st });
        });
        this.toolHost.onCardEvent((payload) => {
            if (payload?.card) {
                this.store.upsertCard(payload.card);
            }
            this.post(payload);
        });
    }
    recordSseEvent(type, data) {
        if (type === "step") {
            const action = String(data.action || "");
            if (action && action !== "done") {
                this.store.recordToolStep(action, String(data.target || ""), String(data.batch || ""));
            }
        }
        else if (type === "tool_result") {
            this.store.recordToolResult(String(data.action || ""), String(data.result || ""));
        }
        else if (type === "plan") {
            const steps = Array.isArray(data.steps) ? data.steps.map(String) : [];
            const files = Array.isArray(data.files) ? data.files.map(String) : [];
            this.store.recordPlan(String(data.goal || ""), steps, files);
        }
        else if (type === "done") {
            const metaParts = [data.provider ? String(data.provider) : "", data.model ? String(data.model) : ""];
            if (Array.isArray(data.edited) && data.edited.length > 0) {
                metaParts.push("edited: " + data.edited.map(String).join(", "));
            }
            this.store.recordAssistantDone(String(data.message || ""), metaParts.filter(Boolean).join(" • "));
        }
        else if (type === "error") {
            this.store.recordError(String(data.message || "Unknown sidecar error"));
        }
    }
    async syncSidecarHistory() {
        if (!this.sidecar.getPort())
            return;
        try {
            const active = this.store.getActiveSession();
            await this.sidecar.request("POST", "/api/history/restore", {
                history: active.sidecarHistory,
            }, 5000);
        }
        catch {
            // Ignore if sidecar busy/restarting
        }
    }
    getSelectedProviderAndModel() {
        return {
            provider: this.selectedProvider || "lmstudio",
            model: this.selectedModel || "auto",
        };
    }
    resolveWebviewView(webviewView) {
        this.view = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
        };
        const nonce = crypto.randomBytes(16).toString("hex");
        webviewView.webview.html = (0, chatWebviewHtml_1.getChatWebviewHtml)(nonce, this.selectedProvider, this.selectedMode, this.selectedRole);
        webviewView.webview.onDidReceiveMessage((msg) => {
            void this.handleMessage(msg);
        });
    }
    async openPanel() {
        try {
            await vscode.commands.executeCommand("workbench.action.focusAuxiliaryBar");
        }
        catch {
            // Ignore if host version lacks auxiliary bar command
        }
        try {
            await vscode.commands.executeCommand("hellogemini.chatView.focus");
        }
        catch {
            await vscode.commands.executeCommand("workbench.view.extension.hellogemini-chat");
        }
    }
    async newChat() {
        this.toolHost.cancelAllPending();
        this.store.startNewSession(this.selectedMode, this.selectedProvider, this.selectedModel, this.selectedRole);
        try {
            await this.sidecar.request("POST", "/api/chat/new", {});
        }
        catch (err) {
            this.sidecar.output.appendLine(`[chat] newChat failed: ${err instanceof Error ? err.message : String(err)}`);
        }
        this.post({
            type: "resetChatUi",
            sessions: this.store.listSummaries(),
        });
    }
    async refreshHydration() {
        const active = this.store.getActiveSession();
        const sessions = this.store.listSummaries();
        try {
            const health = await this.sidecar.request("GET", "/api/health");
            const keyStatus = await this.secretManager.getKeyStatusForUi();
            const endpoints = this.secretManager.getEndpointEnv();
            await this.syncSidecarHistory();
            this.post({
                type: "status",
                status: "ready",
                port: this.sidecar.getPort(),
                pid: health.pid ?? this.sidecar.getPid(),
            });
            this.post({
                type: "hydrate",
                providers: health.providers || [],
                roles: health.roles || [],
                keyStatus,
                endpoints,
                mode: this.selectedMode,
                role: this.selectedRole,
                provider: this.selectedProvider,
                model: this.selectedModel,
                activeSession: active,
                sessions,
            });
        }
        catch (err) {
            this.post({
                type: "status",
                status: "error",
                detail: err instanceof Error ? err.message : String(err),
            });
            this.post({
                type: "hydrate",
                providers: [],
                roles: [],
                keyStatus: await this.secretManager.getKeyStatusForUi(),
                endpoints: this.secretManager.getEndpointEnv(),
                mode: this.selectedMode,
                role: this.selectedRole,
                provider: this.selectedProvider,
                model: this.selectedModel,
                activeSession: active,
                sessions,
            });
        }
    }
    async handleMessage(msg) {
        const t = String(msg?.type || "");
        if (t === "webviewReady") {
            await this.refreshHydration();
            return;
        }
        if (t === "sendChat") {
            const text = String(msg.text || "").trim();
            const provider = String(msg.provider || this.selectedProvider || "lmstudio").trim();
            const model = String(msg.model || "auto").trim();
            const modeRaw = String(msg.mode || this.selectedMode || "agent").trim().toLowerCase();
            const mode = modeRaw === "plan" || modeRaw === "ask" ? modeRaw : "agent";
            const role = (0, sessionStore_1.normalizeRole)(String(msg.role || this.selectedRole || "coder"));
            if (!text)
                return;
            this.selectedProvider = provider;
            this.selectedModel = model;
            this.selectedMode = mode;
            this.selectedRole = role;
            this.store.recordUserPrompt(text, mode, provider, model, role);
            this.post({ type: "sessionsUpdated", sessions: this.store.listSummaries() });
            try {
                await this.sidecar.request("POST", "/api/task", {
                    task: text,
                    mode,
                    role,
                    provider,
                    pin_model: model,
                    auto_writes: false,
                });
            }
            catch (err) {
                const errMsg = err instanceof Error ? err.message : String(err);
                this.store.recordError(errMsg);
                this.post({
                    type: "chatError",
                    message: errMsg,
                });
            }
            return;
        }
        if (t === "stopChat") {
            this.toolHost.cancelAllPending();
            try {
                await this.sidecar.request("POST", "/api/stop", {});
            }
            catch {
                // Ignore
            }
            return;
        }
        if (t === "cardAction") {
            const id = String(msg.id || "").trim();
            const action = String(msg.action || "").trim();
            if (!id)
                return;
            if (action === "openDiff") {
                await this.diffManager.openDiffById(id);
            }
            else if (action === "approve") {
                await this.toolHost.resolveDecision(id, true);
            }
            else if (action === "reject") {
                await this.toolHost.resolveDecision(id, false);
            }
            return;
        }
        if (t === "newChat") {
            await this.newChat();
            return;
        }
        if (t === "restoreSession") {
            const sid = String(msg.id || "").trim();
            const restored = this.store.selectSession(sid);
            if (!restored)
                return;
            this.toolHost.cancelAllPending();
            this.selectedMode = restored.mode;
            this.selectedRole = (0, sessionStore_1.normalizeRole)(restored.role);
            this.selectedProvider = restored.provider;
            this.selectedModel = restored.model;
            await this.syncSidecarHistory();
            this.post({
                type: "sessionRestored",
                session: restored,
                sessions: this.store.listSummaries(),
            });
            return;
        }
        if (t === "deleteSession") {
            const sid = String(msg.id || "").trim();
            const wasActive = sid === this.store.getActiveSession().id;
            const next = this.store.deleteSession(sid, this.selectedMode, this.selectedProvider);
            if (wasActive) {
                this.toolHost.cancelAllPending();
                await this.syncSidecarHistory();
                this.post({
                    type: "sessionRestored",
                    session: next,
                    sessions: this.store.listSummaries(),
                });
            }
            else {
                this.post({ type: "sessionsUpdated", sessions: this.store.listSummaries() });
            }
            return;
        }
        if (t === "syncProviders") {
            try {
                const provider = typeof msg.provider === "string" ? msg.provider : undefined;
                await this.sidecar.request("POST", "/api/providers/sync", provider ? { provider } : {}, 15000);
                await this.refreshHydration();
            }
            catch (err) {
                this.post({
                    type: "chatError",
                    message: `Sync failed: ${err instanceof Error ? err.message : String(err)}`,
                });
            }
            return;
        }
        if (t === "selectMode") {
            const m = String(msg.mode || "agent").trim().toLowerCase();
            this.selectedMode = m === "plan" || m === "ask" ? m : "agent";
            this.store.updateActivePreferences(this.selectedMode, this.selectedProvider, this.selectedModel, this.selectedRole);
            await vscode.workspace.getConfiguration("hellogemini").update("defaultMode", this.selectedMode, vscode.ConfigurationTarget.Global);
            try {
                await this.sidecar.request("POST", "/api/settings", { mode: this.selectedMode });
            }
            catch {
                // Ignore if offline
            }
            return;
        }
        if (t === "selectRole") {
            this.selectedRole = (0, sessionStore_1.normalizeRole)(String(msg.role || "coder"));
            this.store.updateActivePreferences(this.selectedMode, this.selectedProvider, this.selectedModel, this.selectedRole);
            await vscode.workspace.getConfiguration("hellogemini").update("defaultRole", this.selectedRole, vscode.ConfigurationTarget.Global);
            try {
                await this.sidecar.request("POST", "/api/settings", { role: this.selectedRole });
            }
            catch {
                // Ignore if offline
            }
            return;
        }
        if (t === "selectProvider") {
            const provider = String(msg.provider || "lmstudio");
            this.selectedProvider = provider;
            this.selectedModel = "auto";
            this.store.updateActivePreferences(this.selectedMode, this.selectedProvider, this.selectedModel, this.selectedRole);
            await vscode.workspace.getConfiguration("hellogemini").update("defaultProvider", provider, vscode.ConfigurationTarget.Global);
            try {
                await this.sidecar.request("POST", "/api/settings", { provider });
                if (provider === "lmstudio" || provider === "ollama" || provider === "openrouter" || provider === "custom") {
                    await this.sidecar.request("POST", "/api/providers/sync", { provider }, 4000);
                    await this.refreshHydration();
                }
            }
            catch {
                // Ignore if offline
            }
            return;
        }
        if (t === "selectModel") {
            this.selectedModel = String(msg.model || "auto");
            this.store.updateActivePreferences(this.selectedMode, this.selectedProvider, this.selectedModel, this.selectedRole);
            return;
        }
        if (t === "saveApiKey") {
            const envVar = String(msg.envVar || "").trim();
            const val = String(msg.value || "").trim();
            if (!envVar || !val)
                return;
            await this.secretManager.setKey(envVar, val);
            await this.sidecar.pushRuntimeEnv();
            await this.refreshHydration();
            return;
        }
        if (t === "deleteApiKey") {
            const envVar = String(msg.envVar || "").trim();
            if (!envVar)
                return;
            await this.secretManager.deleteKey(envVar);
            await this.sidecar.pushRuntimeEnv();
            await this.refreshHydration();
            return;
        }
        if (t === "saveEndpoints") {
            const cfg = vscode.workspace.getConfiguration("hellogemini");
            await cfg.update("openrouterBaseUrl", String(msg.openrouterBaseUrl || "https://openrouter.ai/api/v1"), vscode.ConfigurationTarget.Global);
            await cfg.update("lmstudioBaseUrl", String(msg.lmstudioBaseUrl || "http://localhost:1234"), vscode.ConfigurationTarget.Global);
            await cfg.update("ollamaBaseUrl", String(msg.ollamaBaseUrl || "http://localhost:11434"), vscode.ConfigurationTarget.Global);
            await cfg.update("customBaseUrl", String(msg.customBaseUrl || ""), vscode.ConfigurationTarget.Global);
            await cfg.update("customModel", String(msg.customModel || ""), vscode.ConfigurationTarget.Global);
            await this.sidecar.pushRuntimeEnv();
            await this.refreshHydration();
        }
    }
    post(payload) {
        void this.view?.webview.postMessage(payload);
    }
}
exports.ChatViewProvider = ChatViewProvider;
