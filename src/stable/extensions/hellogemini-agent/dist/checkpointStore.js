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
exports.CheckpointManager = void 0;
const crypto = __importStar(require("node:crypto"));
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
const vscode = __importStar(require("vscode"));
const MAX_GROUPS = 25;
/**
 * Git-independent file checkpoint store backed by extension globalStorage.
 * Groups multi-file agent edits from the same task so "Undo last agent change"
 * can revert an entire task atomically without requiring a git repository.
 */
class CheckpointManager {
    getWorkspaceRoot;
    output;
    storePath;
    groups = [];
    activeGroupId = null;
    activeGroupLabel = "Agent edit";
    onDidChangeEmitter = new vscode.EventEmitter();
    onDidChange = this.onDidChangeEmitter.event;
    constructor(globalStorageUri, getWorkspaceRoot, output) {
        this.getWorkspaceRoot = getWorkspaceRoot;
        this.output = output;
        const rootKey = crypto
            .createHash("sha256")
            .update(path.resolve(getWorkspaceRoot()).toLowerCase())
            .digest("hex")
            .slice(0, 12);
        const dir = path.join(globalStorageUri.fsPath, "checkpoints");
        fs.mkdirSync(dir, { recursive: true });
        this.storePath = path.join(dir, `${rootKey}.json`);
        this.load();
    }
    load() {
        try {
            if (fs.existsSync(this.storePath)) {
                const raw = JSON.parse(fs.readFileSync(this.storePath, "utf8"));
                if (Array.isArray(raw)) {
                    this.groups = raw.filter((g) => g && typeof g.id === "string" && g.files && typeof g.files === "object");
                }
            }
        }
        catch (err) {
            this.output.appendLine(`[checkpoint] Failed loading store: ${err instanceof Error ? err.message : String(err)}`);
            this.groups = [];
        }
    }
    persist() {
        try {
            if (this.groups.length > MAX_GROUPS) {
                this.groups = this.groups.slice(-MAX_GROUPS);
            }
            fs.writeFileSync(this.storePath, JSON.stringify(this.groups), "utf8");
        }
        catch (err) {
            this.output.appendLine(`[checkpoint] Failed saving store: ${err instanceof Error ? err.message : String(err)}`);
        }
        this.onDidChangeEmitter.fire(this.getSummary());
    }
    beginTask(label) {
        this.activeGroupId = `cp-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`;
        this.activeGroupLabel = String(label || "Agent edit").slice(0, 80);
    }
    endTask() {
        this.activeGroupId = null;
    }
    recordBeforeWrite(relPath, existed, oldContent, labelOverride) {
        const cleanRel = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
        if (!cleanRel)
            return;
        const gid = this.activeGroupId || `cp-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`;
        let grp = this.groups.find((g) => g.id === gid);
        if (!grp) {
            grp = {
                id: gid,
                label: String(labelOverride || this.activeGroupLabel || "Agent edit").slice(0, 80),
                createdAt: Date.now(),
                files: {},
            };
            this.groups.push(grp);
        }
        // Keep earliest snapshot per file inside the group so multi-edit tasks restore true pre-task state
        if (!grp.files[cleanRel]) {
            grp.files[cleanRel] = {
                relPath: cleanRel,
                existed,
                oldContent: existed ? oldContent : "",
            };
        }
        this.persist();
    }
    getSummary() {
        const last = this.groups[this.groups.length - 1];
        return {
            count: this.groups.length,
            lastLabel: last?.label,
            lastFiles: last ? Object.keys(last.files) : [],
        };
    }
    listCheckpoints() {
        return this.groups
            .slice()
            .reverse()
            .map((g) => ({
            id: g.id,
            label: g.label,
            createdAt: g.createdAt,
            files: Object.keys(g.files),
        }));
    }
    async rollbackTo(checkpointId) {
        const idx = this.groups.findIndex((g) => g.id === checkpointId);
        if (idx < 0) {
            return { ok: false, message: "Checkpoint not found.", restored: [] };
        }
        const allRestored = [];
        while (this.groups.length - 1 >= idx) {
            const res = await this.undoLast();
            allRestored.push(...res.restored);
            if (!res.ok) {
                return { ok: false, message: res.message, restored: allRestored };
            }
        }
        return {
            ok: true,
            message: `Rolled back ${allRestored.length} file change(s).`,
            restored: allRestored,
        };
    }
    async undoLast() {
        const grp = this.groups[this.groups.length - 1];
        if (!grp) {
            return { ok: false, message: "No agent checkpoints available to undo.", restored: [] };
        }
        const rootFs = path.resolve(this.getWorkspaceRoot());
        const entries = Object.values(grp.files);
        const restored = [];
        const errors = [];
        for (const entry of entries) {
            const targetFs = path.resolve(rootFs, entry.relPath);
            if (targetFs !== rootFs && !targetFs.startsWith(rootFs + path.sep)) {
                errors.push(`Blocked unsafe path: ${entry.relPath}`);
                continue;
            }
            const uri = vscode.Uri.file(targetFs);
            try {
                if (entry.existed) {
                    fs.mkdirSync(path.dirname(targetFs), { recursive: true });
                    const bytes = Buffer.from(entry.oldContent, "utf8");
                    await vscode.workspace.fs.writeFile(uri, bytes);
                    restored.push(`restored ${entry.relPath}`);
                }
                else {
                    try {
                        await vscode.workspace.fs.delete(uri, { useTrash: false });
                        restored.push(`removed ${entry.relPath}`);
                    }
                    catch {
                        if (fs.existsSync(targetFs)) {
                            fs.unlinkSync(targetFs);
                            restored.push(`removed ${entry.relPath}`);
                        }
                    }
                }
            }
            catch (err) {
                errors.push(`${entry.relPath}: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        if (errors.length === 0) {
            this.groups.pop();
            this.persist();
            return {
                ok: true,
                message: restored.length
                    ? `Undo complete (${grp.label}): ${restored.join(", ")}`
                    : "Checkpoint had no modified files.",
                restored,
            };
        }
        this.persist();
        return {
            ok: false,
            message: `Undo partial errors: ${errors.join("; ")}`,
            restored,
        };
    }
}
exports.CheckpointManager = CheckpointManager;
