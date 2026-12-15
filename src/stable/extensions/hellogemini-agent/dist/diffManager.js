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
exports.DiffManager = exports.DIFF_SCHEME = void 0;
const vscode = __importStar(require("vscode"));
exports.DIFF_SCHEME = "hellogemini-diff";
class DiffManager {
    output;
    onDidChangeEmitter = new vscode.EventEmitter();
    onDidChange = this.onDidChangeEmitter.event;
    onDidChangePendingEmitter = new vscode.EventEmitter();
    onDidChangePending = this.onDidChangePendingEmitter.event;
    virtualContents = new Map();
    pendingById = new Map();
    uriToId = new Map();
    constructor(output) {
        this.output = output;
    }
    listPending() {
        return Array.from(this.pendingById.values())
            .filter((e) => !e.settled)
            .map((e) => ({ id: e.id, relPath: e.relPath, title: e.title, isNew: e.isNew }));
    }
    provideTextDocumentContent(uri) {
        return this.virtualContents.get(uri.toString()) ?? "";
    }
    hasPending(id) {
        const entry = this.pendingById.get(id);
        return Boolean(entry && !entry.settled);
    }
    async createAndWaitDiff(opts) {
        const cleanRel = opts.relPath.replace(/\\/g, "/").replace(/^\/+/, "");
        const rightUri = vscode.Uri.from({
            scheme: exports.DIFF_SCHEME,
            path: `/${opts.id}/${cleanRel}`,
        });
        let leftUri;
        if (opts.isNew) {
            leftUri = vscode.Uri.from({
                scheme: exports.DIFF_SCHEME,
                path: `/${opts.id}/__empty__/${cleanRel}`,
            });
            this.virtualContents.set(leftUri.toString(), opts.oldContent || "");
            this.onDidChangeEmitter.fire(leftUri);
        }
        else {
            leftUri = opts.targetUri;
        }
        this.virtualContents.set(rightUri.toString(), opts.newContent);
        this.onDidChangeEmitter.fire(rightUri);
        this.uriToId.set(rightUri.toString(), opts.id);
        this.uriToId.set(leftUri.toString(), opts.id);
        const title = opts.title || `HelloGemini Diff: ${opts.relPath}`;
        return new Promise((resolve) => {
            const entry = {
                id: opts.id,
                relPath: opts.relPath,
                targetUri: opts.targetUri,
                leftUri,
                rightUri,
                isNew: opts.isNew,
                newContent: opts.newContent,
                title,
                settled: false,
                resolve,
                onBeforeApply: opts.onBeforeApply,
                onSettled: opts.onSettled,
            };
            this.pendingById.set(opts.id, entry);
            void this.updateDiffContext();
            void this.openDiffById(opts.id);
        });
    }
    async openDiffById(idOrUri) {
        const entry = this.resolveEntry(idOrUri);
        if (!entry)
            return false;
        try {
            await vscode.commands.executeCommand("vscode.diff", entry.leftUri, entry.rightUri, entry.title, { preview: false, preserveFocus: true });
            return true;
        }
        catch (err) {
            this.output.appendLine(`[diff] Failed to open vscode.diff for ${entry.relPath}: ${err instanceof Error ? err.message : String(err)}`);
            return false;
        }
    }
    async applyDiff(idOrUri) {
        const entry = this.resolveEntry(idOrUri);
        if (!entry || entry.settled) {
            return { ok: false, error: "No matching pending diff to apply." };
        }
        try {
            const edit = new vscode.WorkspaceEdit();
            if (entry.isNew) {
                edit.createFile(entry.targetUri, { ignoreIfExists: true });
                edit.insert(entry.targetUri, new vscode.Position(0, 0), entry.newContent);
            }
            else {
                const doc = await vscode.workspace.openTextDocument(entry.targetUri);
                const lastLine = Math.max(0, doc.lineCount - 1);
                const fullRange = new vscode.Range(new vscode.Position(0, 0), doc.lineAt(lastLine).range.end);
                const textToApply = doc.eol === vscode.EndOfLine.CRLF
                    ? entry.newContent.replace(/\r?\n/g, "\r\n")
                    : entry.newContent.replace(/\r\n/g, "\n");
                edit.replace(entry.targetUri, fullRange, textToApply);
            }
            await entry.onBeforeApply?.();
            const okEdit = await vscode.workspace.applyEdit(edit);
            if (!okEdit) {
                const msg = `WorkspaceEdit returned false for ${entry.relPath}`;
                this.finishEntry(entry, "rejected", msg);
                return { ok: false, error: msg, relPath: entry.relPath };
            }
            const savedDoc = await vscode.workspace.openTextDocument(entry.targetUri);
            await savedDoc.save();
            await this.closeDiffTabs(entry);
            await vscode.window.showTextDocument(savedDoc, { preview: false, preserveFocus: true });
            this.finishEntry(entry, "applied");
            return { ok: true, relPath: entry.relPath };
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            this.output.appendLine(`[diff] Apply failed for ${entry.relPath}: ${msg}`);
            this.finishEntry(entry, "rejected", msg);
            return { ok: false, error: msg, relPath: entry.relPath };
        }
    }
    async rejectDiff(idOrUri) {
        const entry = this.resolveEntry(idOrUri);
        if (!entry || entry.settled)
            return false;
        await this.closeDiffTabs(entry);
        this.finishEntry(entry, "rejected");
        return true;
    }
    rejectAll(reason) {
        for (const entry of Array.from(this.pendingById.values())) {
            if (!entry.settled) {
                void this.closeDiffTabs(entry);
                this.finishEntry(entry, "rejected", reason);
            }
        }
    }
    resolveEntry(idOrUri) {
        if (typeof idOrUri === "string") {
            const direct = this.pendingById.get(idOrUri);
            if (direct && !direct.settled)
                return direct;
        }
        if (idOrUri instanceof vscode.Uri) {
            const id = this.uriToId.get(idOrUri.toString());
            if (id) {
                const byUri = this.pendingById.get(id);
                if (byUri && !byUri.settled)
                    return byUri;
            }
        }
        const activeTabInput = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
        if (activeTabInput instanceof vscode.TabInputTextDiff) {
            const modId = this.uriToId.get(activeTabInput.modified.toString());
            const origId = this.uriToId.get(activeTabInput.original.toString());
            const foundId = modId || origId;
            if (foundId) {
                const entry = this.pendingById.get(foundId);
                if (entry && !entry.settled)
                    return entry;
            }
        }
        const activeUri = vscode.window.activeTextEditor?.document.uri;
        if (activeUri) {
            const id = this.uriToId.get(activeUri.toString());
            if (id) {
                const entry = this.pendingById.get(id);
                if (entry && !entry.settled)
                    return entry;
            }
        }
        const openEntries = Array.from(this.pendingById.values()).filter((e) => !e.settled);
        if (openEntries.length === 1) {
            return openEntries[0];
        }
        return undefined;
    }
    finishEntry(entry, decision, error) {
        if (entry.settled)
            return;
        entry.settled = true;
        this.pendingById.delete(entry.id);
        this.uriToId.delete(entry.rightUri.toString());
        this.uriToId.delete(entry.leftUri.toString());
        this.virtualContents.delete(entry.rightUri.toString());
        if (entry.isNew) {
            this.virtualContents.delete(entry.leftUri.toString());
        }
        void this.updateDiffContext();
        try {
            entry.onSettled?.(decision, error);
        }
        finally {
            entry.resolve(decision);
        }
    }
    async closeDiffTabs(entry) {
        const rightStr = entry.rightUri.toString();
        const leftStr = entry.leftUri.toString();
        const toClose = [];
        for (const group of vscode.window.tabGroups.all) {
            for (const tab of group.tabs) {
                if (tab.input instanceof vscode.TabInputTextDiff) {
                    if (tab.input.modified.toString() === rightStr || tab.input.original.toString() === leftStr) {
                        toClose.push(tab);
                    }
                }
            }
        }
        if (toClose.length > 0) {
            try {
                await vscode.window.tabGroups.close(toClose, true);
            }
            catch {
                // Ignore if user already closed tab
            }
        }
    }
    async updateDiffContext() {
        const pending = this.listPending();
        this.onDidChangePendingEmitter.fire(pending);
        const hasPending = pending.length > 0;
        try {
            await vscode.commands.executeCommand("setContext", "hellogemini.hasPendingDiff", hasPending);
        }
        catch {
            // Ignore context update failures
        }
    }
    dispose() {
        this.rejectAll("Extension disposed");
        this.onDidChangePendingEmitter.dispose();
        this.onDidChangeEmitter.dispose();
    }
}
exports.DiffManager = DiffManager;
