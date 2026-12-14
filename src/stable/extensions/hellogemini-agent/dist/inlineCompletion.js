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
exports.HelloGeminiInlineCompletionProvider = void 0;
const path = __importStar(require("node:path"));
const vscode = __importStar(require("vscode"));
function isSecretFilePath(fsPath) {
    const base = path.basename(fsPath).toLowerCase();
    return (base === ".env" ||
        base.startsWith(".env.") ||
        base.endsWith(".pem") ||
        base.endsWith(".key") ||
        base.startsWith("id_rsa") ||
        base.includes("secret"));
}
function stripFence(raw) {
    let s = raw.replace(/\r\n/g, "\n");
    const fence = /^```[a-zA-Z0-9_-]*\n([\s\S]*?)\n?```$/;
    const m = fence.exec(s.trim());
    if (m) {
        s = m[1];
    }
    return s;
}
/**
 * Cursor/Continue-style inline ghost-text autocomplete provider backed by
 * the sidecar fast completion endpoint (/api/complete).
 */
class HelloGeminiInlineCompletionProvider {
    sidecar;
    getProviderAndModel;
    debounceTimer;
    pendingResolve;
    constructor(sidecar, getProviderAndModel) {
        this.sidecar = sidecar;
        this.getProviderAndModel = getProviderAndModel;
    }
    async provideInlineCompletionItems(document, position, _context, token) {
        const enabled = vscode.workspace.getConfiguration("hellogemini").get("inlineCompletions", true);
        if (!enabled)
            return [];
        if (document.uri.scheme !== "file" && document.uri.scheme !== "untitled")
            return [];
        if (isSecretFilePath(document.uri.fsPath))
            return [];
        if (!this.sidecar.getPort())
            return [];
        const linePrefix = document.lineAt(position.line).text.slice(0, position.character);
        if (linePrefix.trim().length < 3)
            return [];
        if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = undefined;
        }
        if (this.pendingResolve) {
            this.pendingResolve([]);
            this.pendingResolve = undefined;
        }
        const startOffset = Math.max(0, document.offsetAt(position) - 1200);
        const prefix = document.getText(new vscode.Range(document.positionAt(startOffset), position));
        const endOffset = Math.min(document.getText().length, document.offsetAt(position) + 400);
        const suffix = document.getText(new vscode.Range(position, document.positionAt(endOffset)));
        const { provider, model } = this.getProviderAndModel();
        return new Promise((resolve) => {
            this.pendingResolve = resolve;
            const disp = token.onCancellationRequested(() => {
                if (this.debounceTimer) {
                    clearTimeout(this.debounceTimer);
                    this.debounceTimer = undefined;
                }
                if (this.pendingResolve === resolve) {
                    this.pendingResolve = undefined;
                }
                disp.dispose();
                resolve([]);
            });
            this.debounceTimer = setTimeout(async () => {
                this.debounceTimer = undefined;
                if (token.isCancellationRequested) {
                    disp.dispose();
                    resolve([]);
                    return;
                }
                try {
                    const res = await this.sidecar.request("POST", "/api/complete", {
                        prefix,
                        suffix,
                        languageId: document.languageId,
                        path: path.basename(document.fileName || ""),
                        provider,
                        pin_model: model,
                    }, 5000);
                    if (token.isCancellationRequested || !res?.ok || !res.completion) {
                        disp.dispose();
                        resolve([]);
                        return;
                    }
                    const clean = stripFence(String(res.completion));
                    if (!clean.trim()) {
                        disp.dispose();
                        resolve([]);
                        return;
                    }
                    disp.dispose();
                    if (this.pendingResolve === resolve)
                        this.pendingResolve = undefined;
                    resolve([new vscode.InlineCompletionItem(clean, new vscode.Range(position, position))]);
                }
                catch {
                    disp.dispose();
                    if (this.pendingResolve === resolve)
                        this.pendingResolve = undefined;
                    resolve([]);
                }
            }, 420);
        });
    }
}
exports.HelloGeminiInlineCompletionProvider = HelloGeminiInlineCompletionProvider;
