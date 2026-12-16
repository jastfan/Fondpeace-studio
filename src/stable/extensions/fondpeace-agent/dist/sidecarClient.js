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
exports.SidecarClient = exports.FEATURE_FLAG_KEYS = void 0;
exports.readFeatureFlags = readFeatureFlags;
exports.resolveSidecarScript = resolveSidecarScript;
const node_child_process_1 = require("node:child_process");
const fs = __importStar(require("node:fs"));
const http = __importStar(require("node:http"));
const net = __importStar(require("node:net"));
const path = __importStar(require("node:path"));
const vscode = __importStar(require("vscode"));
exports.FEATURE_FLAG_KEYS = [
    "composerReview",
    "shadowVerify",
    "semanticIndexV2",
    "nextEditPrediction",
    "memoriesAndCustomCommands",
    "backgroundAgentsAndArtifacts",
    "browserPreviewAgent",
    "docsAndWebContext",
    "hooksAndAllowlist",
    "modelRouterAndEval",
];
function readFeatureFlags() {
    const cfg = vscode.workspace.getConfiguration("fondpeace");
    const out = {};
    for (const k of exports.FEATURE_FLAG_KEYS) {
        out[k] = Boolean(cfg.get(`features.${k}`, true));
    }
    return out;
}
function resolveSidecarScript() {
    // Always resolves relative to __dirname (dist/sidecar/web.py) — never traverses parent directories.
    return path.join(__dirname, "sidecar", "web.py");
}
function findFreePort() {
    return new Promise((resolve, reject) => {
        const srv = net.createServer();
        srv.unref();
        srv.on("error", reject);
        srv.listen(0, "127.0.0.1", () => {
            const addr = srv.address();
            if (addr && typeof addr === "object") {
                const port = addr.port;
                srv.close(() => resolve(port));
            }
            else {
                srv.close(() => reject(new Error("Could not allocate local port")));
            }
        });
    });
}
function getPythonCommand() {
    const configured = vscode.workspace.getConfiguration("fondpeace").get("pythonPath", "").trim();
    if (configured)
        return configured;
    return process.platform === "win32" ? "python" : "python3";
}
function getWorkspaceRoot(fallbackDir) {
    const folders = vscode.workspace.workspaceFolders;
    if (folders && folders.length > 0) {
        return folders[0].uri.fsPath;
    }
    return fallbackDir;
}
class SidecarClient extends vscode.Disposable {
    context;
    secretManager;
    output;
    proc = null;
    port = null;
    sseReq = null;
    lastEventId = 0;
    disposed = false;
    startPromise = null;
    reconnectTimer = null;
    onSseEmitter = new vscode.EventEmitter();
    onStatusEmitter = new vscode.EventEmitter();
    onSseEvent = this.onSseEmitter.event;
    onStatusChanged = this.onStatusEmitter.event;
    constructor(context, secretManager, output) {
        super(() => this.dispose());
        this.context = context;
        this.secretManager = secretManager;
        this.output = output;
    }
    getPort() {
        return this.port;
    }
    getPid() {
        return this.proc?.pid ?? null;
    }
    async ensureStarted() {
        if (this.port && this.proc && !this.proc.killed) {
            return this.port;
        }
        if (this.startPromise) {
            return this.startPromise;
        }
        this.startPromise = this.spawnSidecar().finally(() => {
            this.startPromise = null;
        });
        return this.startPromise;
    }
    async spawnSidecar() {
        const webPy = resolveSidecarScript();
        if (!fs.existsSync(webPy)) {
            throw new Error(`Bundled sidecar missing at ${webPy}`);
        }
        const stateDir = this.context.globalStorageUri.fsPath;
        fs.mkdirSync(stateDir, { recursive: true });
        const workspaceRoot = getWorkspaceRoot(path.join(stateDir, "default-workspace"));
        fs.mkdirSync(workspaceRoot, { recursive: true });
        const chosenPort = await findFreePort();
        const { env: secretEnv, unset } = await this.secretManager.buildRuntimeEnv();
        const childEnv = {
            ...process.env,
            ...secretEnv,
            PYTHONUNBUFFERED: "1",
            FONDPEACE_STATE_DIR: stateDir,
            FONDPEACE_EXTENSION_ROOT: this.context.extensionPath,
            FONDPEACE_NO_DOTENV: "1",
            FONDPEACE_NO_DOTENV_WRITE: "1",
            FONDPEACE_VSCODE_TOOLS: "1",
            HELLOGEMINI_STATE_DIR: stateDir,
            HELLOGEMINI_EXTENSION_ROOT: this.context.extensionPath,
            HELLOGEMINI_NO_DOTENV: "1",
            HELLOGEMINI_NO_DOTENV_WRITE: "1",
            HELLOGEMINI_VSCODE_TOOLS: "1",
        };
        for (const k of unset) {
            delete childEnv[k];
        }
        const pyCmd = getPythonCommand();
        this.onStatusEmitter.fire({ status: "starting" });
        this.output.appendLine(`[sidecar] Spawning ${pyCmd} -u "${webPy}" "${workspaceRoot}" --port ${chosenPort}`);
        const child = (0, node_child_process_1.spawn)(pyCmd, ["-u", webPy, workspaceRoot, "--port", String(chosenPort)], {
            cwd: stateDir,
            env: childEnv,
            stdio: ["ignore", "pipe", "pipe"],
            windowsHide: true,
        });
        this.proc = child;
        this.port = null;
        this.lastEventId = 0;
        let stderrTail = "";
        let exitedEarly = false;
        child.stdout?.on("data", (chunk) => {
            const txt = chunk.toString("utf8");
            for (const ln of txt.split(/\r?\n/)) {
                if (ln.trim())
                    this.output.appendLine(`[py] ${ln}`);
            }
        });
        child.stderr?.on("data", (chunk) => {
            const txt = chunk.toString("utf8");
            stderrTail = (stderrTail + txt).slice(-1200);
            for (const ln of txt.split(/\r?\n/)) {
                if (ln.trim())
                    this.output.appendLine(`[py:err] ${ln}`);
            }
        });
        child.on("exit", (code, sig) => {
            exitedEarly = true;
            this.output.appendLine(`[sidecar] Process exited (code=${code}, signal=${sig})`);
            if (this.proc === child) {
                this.proc = null;
                this.port = null;
                this.closeSse();
                if (!this.disposed) {
                    this.onStatusEmitter.fire({ status: "offline", detail: `Exited (${code ?? sig})` });
                }
            }
        });
        for (let i = 0; i < 100; i++) {
            await new Promise((r) => setTimeout(r, 200));
            if (exitedEarly) {
                throw new Error(`Python sidecar exited before becoming ready: ${stderrTail || "unknown error"}`);
            }
            try {
                const health = await this.rawRequest(chosenPort, "GET", "/api/health", undefined, 1000);
                if (health && health.ok) {
                    this.port = chosenPort;
                    this.output.appendLine(`[sidecar] Healthy on 127.0.0.1:${chosenPort} (pid=${health.pid}, dir=${health.sidecar_dir})`);
                    this.onStatusEmitter.fire({ status: "ready", port: chosenPort, pid: health.pid });
                    this.connectSse(chosenPort);
                    return chosenPort;
                }
            }
            catch {
                // Retry until bound
            }
        }
        try {
            child.kill();
        }
        catch {
            // Ignore
        }
        throw new Error(`Python sidecar did not respond on 127.0.0.1:${chosenPort} within 12s. ${stderrTail}`);
    }
    connectSse(port) {
        this.closeSse();
        if (this.disposed || this.port !== port)
            return;
        const ssePath = this.lastEventId > 0 ? `/api/events?after=${this.lastEventId}` : "/api/events";
        const req = http.request({
            hostname: "127.0.0.1",
            port,
            path: ssePath,
            method: "GET",
            headers: {
                Accept: "text/event-stream",
                "Cache-Control": "no-cache",
            },
        }, (res) => {
            if (res.statusCode !== 200) {
                this.output.appendLine(`[sse] Unexpected status ${res.statusCode}`);
                res.resume();
                this.scheduleSseReconnect(port);
                return;
            }
            this.output.appendLine(`[sse] Connected to http://127.0.0.1:${port}${ssePath}`);
            let buffer = "";
            res.setEncoding("utf8");
            res.on("data", (chunk) => {
                buffer += chunk.replace(/\r\n/g, "\n");
                let sepIdx;
                while ((sepIdx = buffer.indexOf("\n\n")) !== -1) {
                    const rawFrame = buffer.slice(0, sepIdx);
                    buffer = buffer.slice(sepIdx + 2);
                    this.handleSseFrame(rawFrame);
                }
            });
            res.on("end", () => {
                this.output.appendLine("[sse] Stream ended");
                this.scheduleSseReconnect(port);
            });
            res.on("error", (err) => {
                this.output.appendLine(`[sse] Stream error: ${err.message}`);
                this.scheduleSseReconnect(port);
            });
        });
        req.on("error", (err) => {
            if (!this.disposed && this.port === port) {
                this.output.appendLine(`[sse] Request error: ${err.message}`);
                this.scheduleSseReconnect(port);
            }
        });
        req.end();
        this.sseReq = req;
    }
    handleSseFrame(frame) {
        const lines = frame.split("\n");
        let frameId = null;
        const dataParts = [];
        for (const line of lines) {
            if (!line || line.startsWith(":"))
                continue;
            if (line.startsWith("id:")) {
                const parsed = parseInt(line.slice(3).trim(), 10);
                if (!Number.isNaN(parsed))
                    frameId = parsed;
            }
            else if (line.startsWith("data:")) {
                dataParts.push(line.slice(5).trimStart());
            }
        }
        if (dataParts.length === 0)
            return;
        try {
            const evt = JSON.parse(dataParts.join("\n"));
            const eid = frameId ?? evt.id;
            if (typeof eid === "number" && eid > this.lastEventId) {
                this.lastEventId = eid;
            }
            this.onSseEmitter.fire(evt);
        }
        catch {
            // Ignore malformed SSE payload
        }
    }
    scheduleSseReconnect(port) {
        if (this.disposed || this.port !== port || this.reconnectTimer)
            return;
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.disposed && this.port === port) {
                this.connectSse(port);
            }
        }, 1000);
    }
    closeSse() {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        if (this.sseReq) {
            try {
                this.sseReq.destroy();
            }
            catch {
                // Ignore
            }
            this.sseReq = null;
        }
    }
    async request(method, urlPath, body, timeoutMs = 30000) {
        const p = await this.ensureStarted();
        return this.rawRequest(p, method, urlPath, body, timeoutMs);
    }
    rawRequest(port, method, urlPath, body, timeoutMs = 30000) {
        return new Promise((resolve, reject) => {
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http.request({
                hostname: "127.0.0.1",
                port,
                path: urlPath,
                method,
                headers: payload
                    ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
                    : undefined,
                timeout: timeoutMs,
            }, (res) => {
                let raw = "";
                res.setEncoding("utf8");
                res.on("data", (chunk) => {
                    raw += chunk;
                });
                res.on("end", () => {
                    try {
                        const parsed = JSON.parse(raw || "{}");
                        if ((res.statusCode || 500) >= 400 && parsed && typeof parsed === "object" && parsed.error) {
                            reject(new Error(parsed.error));
                            return;
                        }
                        resolve(parsed);
                    }
                    catch {
                        reject(new Error(`Invalid JSON from sidecar (${res.statusCode}): ${raw.slice(0, 200)}`));
                    }
                });
            });
            req.on("error", reject);
            req.on("timeout", () => {
                req.destroy(new Error(`Sidecar ${method} ${urlPath} timed out (${timeoutMs}ms)`));
            });
            if (payload)
                req.write(payload);
            req.end();
        });
    }
    async pushRuntimeEnv() {
        const { env, unset } = await this.secretManager.buildRuntimeEnv();
        return this.request("POST", "/api/runtime_env", { env, unset }, 15000);
    }
    async syncWorkspace() {
        const folders = vscode.workspace.workspaceFolders;
        if (!folders || folders.length === 0 || !this.port)
            return;
        const root = folders[0].uri.fsPath;
        try {
            const h = await this.rawRequest(this.port, "GET", "/api/health", undefined, 2000);
            if (h.root && path.resolve(h.root) !== path.resolve(root) && !h.running) {
                await this.rawRequest(this.port, "POST", "/api/workspace", { root }, 5000);
            }
        }
        catch (err) {
            this.output.appendLine(`[sidecar] Workspace sync skipped: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    async restart() {
        this.stop();
        return this.ensureStarted();
    }
    stop() {
        this.closeSse();
        if (this.proc) {
            const p = this.proc;
            this.proc = null;
            this.port = null;
            try {
                p.kill();
            }
            catch {
                // Ignore
            }
        }
    }
    dispose() {
        this.disposed = true;
        this.stop();
        this.onSseEmitter.dispose();
        this.onStatusEmitter.dispose();
    }
}
exports.SidecarClient = SidecarClient;
