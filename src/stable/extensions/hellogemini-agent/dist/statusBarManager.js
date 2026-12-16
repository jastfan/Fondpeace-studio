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
exports.StatusBarManager = void 0;
const vscode = __importStar(require("vscode"));
function fmtTokens(n) {
    if (!n || n <= 0)
        return "0";
    if (n >= 1000)
        return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
    return String(n);
}
/**
 * Coordinates HelloGemini Studio's right-side status bar telemetry pills
 * (Health, Mode/Role, Provider/Model, Approvals Policy, Token counter).
 */
class StatusBarManager {
    healthItem;
    modeItem;
    modelItem;
    approvalItem;
    tokenItem;
    snap = {
        sidecarStatus: "starting",
        provider: "lmstudio",
        model: "auto",
        mode: "agent",
        role: "coder",
        tokens: 0,
        costUsd: 0,
        approvalPolicy: "manual-writes",
        trusted: vscode.workspace.isTrusted,
    };
    constructor() {
        this.healthItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 105);
        this.modelItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 104);
        this.modeItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 103);
        this.approvalItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 102);
        this.tokenItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 101);
        this.healthItem.command = "hellogemini.openAgentWorkspace";
        this.modelItem.command = "hellogemini.selectModelQuick";
        this.modeItem.command = "hellogemini.selectModeQuick";
        this.approvalItem.command = "hellogemini.toggleApprovalMode";
        this.tokenItem.command = "hellogemini.openSettingsCenter";
        for (const item of [this.healthItem, this.modelItem, this.modeItem, this.approvalItem, this.tokenItem]) {
            item.show();
        }
        this.render();
    }
    update(patch) {
        this.snap = { ...this.snap, ...patch, trusted: vscode.workspace.isTrusted };
        this.render();
    }
    updateFromHealth(health, port) {
        const tu = health.token_usage;
        const costVal = Number(health.cost_usd ?? this.snap.costUsd ?? 0);
        this.update({
            sidecarStatus: "ready",
            port: port ?? undefined,
            pid: health.pid,
            tokens: Number(tu?.total ?? this.snap.tokens ?? 0),
            costUsd: Number.isFinite(costVal) ? costVal : 0,
        });
    }
    render() {
        const s = this.snap;
        if (s.sidecarStatus === "ready" && s.port) {
            this.healthItem.text = `$(sparkle) HelloGemini :${s.port}`;
            this.healthItem.tooltip = `HelloGemini Sidecar Online (127.0.0.1:${s.port}, pid ${s.pid ?? "?"}) — Click to open Agent Workspace (Ctrl+I)`;
            this.healthItem.backgroundColor = undefined;
        }
        else if (s.sidecarStatus === "starting") {
            this.healthItem.text = "$(sync~spin) HelloGemini";
            this.healthItem.tooltip = "Starting HelloGemini Python sidecar...";
            this.healthItem.backgroundColor = undefined;
        }
        else {
            this.healthItem.text = "$(warning) HelloGemini: Offline";
            this.healthItem.tooltip = "Sidecar offline — Click to open Agent Workspace or run HelloGemini: Restart Sidecar";
            this.healthItem.backgroundColor = new vscode.ThemeColor("statusBarItem.warningBackground");
        }
        const shortModel = (s.model && s.model !== "auto" ? s.model : `${s.provider}:auto`).slice(0, 26);
        this.modelItem.text = `$(chip) ${shortModel}`;
        this.modelItem.tooltip = `Active Model: ${s.provider} / ${s.model} — Click to switch model or open Model Hub (Ctrl+Shift+M)`;
        const modeTitle = s.mode ? s.mode.charAt(0).toUpperCase() + s.mode.slice(1) : "Agent";
        const roleTitle = s.role ? s.role.charAt(0).toUpperCase() + s.role.slice(1) : "Coder";
        this.modeItem.text = `$(hubot) ${modeTitle} · ${roleTitle}`;
        this.modeItem.tooltip = `Agent Mode: ${modeTitle} | Role: ${roleTitle} — Click to switch`;
        if (!s.trusted) {
            this.approvalItem.text = "$(lock) Restricted";
            this.approvalItem.tooltip = "Restricted Mode (untrusted workspace): Ask, Plan, Models & Explore only";
            this.approvalItem.backgroundColor = new vscode.ThemeColor("statusBarItem.warningBackground");
        }
        else if (s.approvalPolicy === "manual-all" || s.approvalPolicy === "ask-every") {
            this.approvalItem.text = "$(shield) Strict";
            this.approvalItem.tooltip = "Approvals: Strict (writes, commands & read confirmations) — Click to cycle";
            this.approvalItem.backgroundColor = undefined;
        }
        else if (s.approvalPolicy === "auto-safe") {
            this.approvalItem.text = "$(shield) Auto-Safe";
            this.approvalItem.tooltip = "Approvals: Auto-Safe (allowlisted safe commands auto-run; writes/risky manual) — Click to cycle";
            this.approvalItem.backgroundColor = undefined;
        }
        else {
            this.approvalItem.text = "$(shield) Guarded";
            this.approvalItem.tooltip = "Approvals: Guarded (reads auto, writes/commands manual diff approval) — Click to cycle";
            this.approvalItem.backgroundColor = undefined;
        }
        const costSuffix = s.costUsd && s.costUsd > 0 ? ` · $${s.costUsd.toFixed(4)}` : "";
        this.tokenItem.text = `$(pulse) Tok: ${fmtTokens(s.tokens)}${costSuffix}`;
        this.tokenItem.tooltip = `Session Tokens: ${s.tokens}${costSuffix} — Click to open HelloGemini Control Center`;
    }
    dispose() {
        this.healthItem.dispose();
        this.modeItem.dispose();
        this.modelItem.dispose();
        this.approvalItem.dispose();
        this.tokenItem.dispose();
    }
}
exports.StatusBarManager = StatusBarManager;
