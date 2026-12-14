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
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const chatViewProvider_1 = require("./chatViewProvider");
const checkpointStore_1 = require("./checkpointStore");
const diffManager_1 = require("./diffManager");
const inlineEdit_1 = require("./inlineEdit");
const inlineCompletion_1 = require("./inlineCompletion");
const secrets_1 = require("./secrets");
const sidecarClient_1 = require("./sidecarClient");
const vscodeTools_1 = require("./vscodeTools");
let sidecarRef = null;
async function activate(context) {
    const output = vscode.window.createOutputChannel("HelloGemini Agent");
    output.appendLine(`[ext] Activating hellogemini-agent (sidecar path: ${(0, sidecarClient_1.resolveSidecarScript)()})`);
    const secretManager = new secrets_1.SecretManager(context.secrets);
    const sidecar = new sidecarClient_1.SidecarClient(context, secretManager, output);
    const diffManager = new diffManager_1.DiffManager(output);
    let toolHostRef = null;
    const checkpoints = new checkpointStore_1.CheckpointManager(context.globalStorageUri, () => toolHostRef?.getWorkspaceRoot() || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd(), output);
    const toolHost = new vscodeTools_1.VscodeToolHost(sidecar, diffManager, checkpoints, context.extensionPath);
    toolHostRef = toolHost;
    sidecarRef = sidecar;
    const chatProvider = new chatViewProvider_1.ChatViewProvider(context, secretManager, sidecar, toolHost, diffManager, checkpoints);
    context.subscriptions.push(output, sidecar, diffManager, toolHost, vscode.workspace.registerTextDocumentContentProvider(diffManager_1.DIFF_SCHEME, diffManager), vscode.window.registerWebviewViewProvider(chatViewProvider_1.ChatViewProvider.viewId, chatProvider, {
        webviewOptions: { retainContextWhenHidden: true },
    }), vscode.languages.registerInlineCompletionItemProvider({ pattern: "**" }, new inlineCompletion_1.HelloGeminiInlineCompletionProvider(sidecar, () => chatProvider.getSelectedProviderAndModel())));
    const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    statusBar.command = "hellogemini.openChat";
    statusBar.text = "$(sparkle) HelloGemini";
    statusBar.tooltip = "Open HelloGemini Agent Chat (Right Sidebar)";
    statusBar.show();
    context.subscriptions.push(statusBar);
    sidecar.onStatusChanged((st) => {
        if (st.status === "ready") {
            statusBar.text = `$(sparkle) HelloGemini :${st.port}`;
            statusBar.tooltip = `Bundled web.py running on 127.0.0.1:${st.port} (pid ${st.pid})`;
        }
        else if (st.status === "starting") {
            statusBar.text = "$(sync~spin) HelloGemini";
        }
        else {
            statusBar.text = "$(warning) HelloGemini: Offline";
        }
    });
    context.subscriptions.push(vscode.commands.registerCommand("hellogemini.openChat", () => chatProvider.openPanel()), vscode.commands.registerCommand("hellogemini.newChat", () => chatProvider.newChat()), vscode.commands.registerCommand("hellogemini.showLogs", () => output.show(true)), vscode.commands.registerCommand("hellogemini.inlineEdit", () => (0, inlineEdit_1.runInlineEdit)(sidecar, diffManager, toolHost, () => chatProvider.getSelectedProviderAndModel(), checkpoints)), vscode.commands.registerCommand("hellogemini.applyDiff", (uri) => diffManager.applyDiff(uri)), vscode.commands.registerCommand("hellogemini.rejectDiff", (uri) => diffManager.rejectDiff(uri)), vscode.commands.registerCommand("hellogemini.undoLastAgentEdit", () => chatProvider.undoLastAgentChange()), vscode.commands.registerCommand("hellogemini.compactContext", () => chatProvider.compactContext()), vscode.commands.registerCommand("hellogemini.toggleInlineCompletions", async () => {
        const cfg = vscode.workspace.getConfiguration("hellogemini");
        const cur = cfg.get("inlineCompletions", true);
        await cfg.update("inlineCompletions", !cur, vscode.ConfigurationTarget.Global);
        vscode.window.showInformationMessage(`HelloGemini Tab Autocomplete: ${!cur ? "Enabled" : "Disabled"}`);
    }), vscode.commands.registerCommand("hellogemini.setApiKey", async () => {
        const changed = await secretManager.promptAndSetKey();
        if (changed) {
            try {
                await sidecar.pushRuntimeEnv();
                await chatProvider.refreshHydration();
                vscode.window.showInformationMessage("HelloGemini API key updated in SecretStorage.");
            }
            catch (err) {
                vscode.window.showErrorMessage(`Sidecar update failed: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
    }), vscode.commands.registerCommand("hellogemini.clearApiKeys", async () => {
        const confirm = await vscode.window.showWarningMessage("Remove all HelloGemini API keys from VS Code SecretStorage?", { modal: true }, "Clear Keys");
        if (confirm !== "Clear Keys")
            return;
        await secretManager.clearAllKeys();
        try {
            await sidecar.pushRuntimeEnv();
            await chatProvider.refreshHydration();
        }
        catch {
            // Ignore if sidecar not started yet
        }
        vscode.window.showInformationMessage("Cleared HelloGemini API keys from SecretStorage.");
    }), vscode.commands.registerCommand("hellogemini.restartSidecar", async () => {
        try {
            const port = await sidecar.restart();
            await chatProvider.refreshHydration();
            vscode.window.showInformationMessage(`HelloGemini Python sidecar restarted on 127.0.0.1:${port}`);
        }
        catch (err) {
            vscode.window.showErrorMessage(`Restart failed: ${err instanceof Error ? err.message : String(err)}`);
        }
    }), vscode.workspace.onDidChangeWorkspaceFolders(() => {
        void sidecar.syncWorkspace();
    }), vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration("hellogemini")) {
            const runtimeKeys = [
                "hellogemini.openrouterBaseUrl",
                "hellogemini.lmstudioBaseUrl",
                "hellogemini.ollamaBaseUrl",
                "hellogemini.customBaseUrl",
                "hellogemini.customModel",
                "hellogemini.pythonPath",
            ];
            if (runtimeKeys.some((k) => e.affectsConfiguration(k))) {
                void sidecar.pushRuntimeEnv().then(() => chatProvider.refreshProvidersOnly()).catch(() => { });
            }
        }
    }));
    void sidecar.ensureStarted().catch((err) => {
        output.appendLine(`[ext] Initial sidecar start failed: ${err instanceof Error ? err.message : String(err)}`);
    });
    if (!context.globalState.get("hellogemini.openedDefaultSidebar")) {
        await context.globalState.update("hellogemini.openedDefaultSidebar", true);
        setTimeout(() => {
            void chatProvider.openPanel();
        }, 900);
    }
}
function deactivate() {
    sidecarRef?.dispose();
    sidecarRef = null;
}
