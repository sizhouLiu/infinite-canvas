// Electron 主进程：app://canvas 加载 web 产物，内嵌 canvas-proxy 与 canvas-agent。
import { app, BrowserWindow, dialog, Menu, net, protocol, shell } from "electron";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, normalize, sep } from "node:path";
import { pathToFileURL } from "node:url";

const AGENT_PORT = 17371;
// 与网页版共用同一个 Agent 配置，token 两边一致，端口冲突时互相复用
const AGENT_CONFIG_FILE = join(homedir(), ".infinite-canvas", "canvas-agent.json");
const appRoot = join(app.isPackaged ? process.resourcesPath : import.meta.dirname, "bundle");
const webRoot = join(appRoot, "web");

const children = new Set();
let runtimeScript = "";

const log = (line) => console.log(`[desktop] ${line}`);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 自定义协议必须在 ready 之前注册；standard + secure 才能让 createBrowserRouter 和 iframe 同源判断正常工作
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();

/** 以 Electron 自带的 Node 运行子进程脚本，日志按行转发到主进程控制台。 */
function startChild(entry) {
    const tag = entry.includes("canvas-agent") ? "agent" : "proxy";
    const child = spawn(process.execPath, [entry], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    for (const stream of [child.stdout, child.stderr]) {
        let rest = "";
        stream.on("data", (chunk) => {
            const lines = (rest + chunk).split(/\r?\n/);
            rest = lines.pop();
            for (const line of lines) if (line.trim()) log(`${tag}: ${line}`);
        });
    }
    child.on("exit", (code) => {
        children.delete(child);
        log(`${tag} 退出（code ${code}）`);
    });
    children.add(child);
    return child;
}

function stopChildren() {
    for (const child of children) {
        if (child.exitCode !== null) continue;
        // Windows 上 Codex 等孙进程必须整棵树结束
        if (process.platform === "win32") spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
        else child.kill("SIGTERM");
    }
    children.clear();
}

/** 端口 0 由系统分配，避免和网页版默认的 23210 抢端口。 */
async function startProxy() {
    const { createProxyServer } = await import(pathToFileURL(join(appRoot, "canvas-proxy/index.js")).href);
    const server = createProxyServer();
    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
    });
    return server.address().port;
}

function readAgentToken() {
    try {
        return JSON.parse(readFileSync(AGENT_CONFIG_FILE, "utf8")).token || "";
    } catch {
        return "";
    }
}

async function fetchAgentConfig() {
    try {
        const res = await net.fetch(`http://127.0.0.1:${AGENT_PORT}/config`);
        const data = await res.json();
        return data?.ok ? data : null;
    } catch {
        return null;
    }
}

/** 启动内置 Agent；端口已被网页版或上次进程占用时直接复用。 */
async function startAgent() {
    const entry = join(appRoot, "canvas-agent/dist/index.js");
    if (!existsSync(entry)) {
        log("缺少 canvas-agent 产物，跳过 Agent 启动");
        return null;
    }
    if (!(await fetchAgentConfig())) {
        startChild(entry);
        for (let i = 0; i < 40 && !(await fetchAgentConfig()); i++) await delay(250);
    }
    const config = await fetchAgentConfig();
    if (!config) {
        log("Canvas Agent 未能启动");
        return null;
    }
    const token = readAgentToken();
    if (!token) log("读不到 Agent token，Agent 面板需要手动连接");
    return { url: config.url || `http://127.0.0.1:${AGENT_PORT}`, token };
}

/** 把 app:// 路径映射到 web 产物；无扩展名且不存在的路径回落到 index.html 交给前端路由。 */
function resolveFile(pathname) {
    let decoded = pathname;
    try {
        decoded = decodeURIComponent(pathname);
    } catch {}
    const file = join(webRoot, normalize(decoded).replace(/^([/\\])+/, ""));
    if (file === webRoot) return join(webRoot, "index.html");
    if (!file.startsWith(webRoot + sep)) return "";
    if (existsSync(file) && extname(file)) return file;
    return extname(decoded) ? "" : join(webRoot, "index.html");
}

function createWindow() {
    const win = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 960,
        minHeight: 640,
        title: "无限画布",
        backgroundColor: "#1c1917",
        show: false,
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    win.once("ready-to-show", () => win.show());
    // 画布里的文档、外链一律交给系统浏览器
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https?:/i.test(url)) shell.openExternal(url);
        return { action: "deny" };
    });
    win.loadURL("app://canvas/");
}

async function bootstrap() {
    protocol.handle("app", (request) => {
        const { pathname } = new URL(request.url);
        // 复用前端的运行期配置入口，注入内嵌代理和 Agent 地址
        if (pathname === "/config.js") return new Response(runtimeScript, { headers: { "content-type": "application/javascript; charset=utf-8" } });
        const file = resolveFile(pathname);
        if (!file) return new Response("not found", { status: 404 });
        return net.fetch(pathToFileURL(file).href);
    });
    const [proxyPort, agent] = await Promise.all([startProxy(), startAgent()]);
    runtimeScript = `window.__RUNTIME_CONFIG__ = ${JSON.stringify({ PROXY_URL: `http://127.0.0.1:${proxyPort}`, AGENT_URL: agent?.url || "", AGENT_TOKEN: agent?.token || "", DESKTOP: process.platform === "win32" ? "win" : "mac" })};\n`;
    log(`代理 http://127.0.0.1:${proxyPort}${agent ? ` · Agent ${agent.url}` : " · Agent 未启动"}`);
    createWindow();
}

app.on("second-instance", () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
});

app.on("will-quit", stopChildren);
process.on("exit", stopChildren);

Menu.setApplicationMenu(
    Menu.buildFromTemplate([
        { role: "appMenu" },
        { role: "editMenu" },
        {
            label: "视图",
            submenu: [{ role: "reload" }, { role: "forceReload" }, { role: "toggleDevTools" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }],
        },
        { role: "windowMenu" },
    ]),
);

app.whenReady()
    .then(bootstrap)
    .then(() => {
        app.on("activate", () => {
            if (BrowserWindow.getAllWindows().length === 0) createWindow();
        });
    })
    .catch((error) => {
        log(error?.stack || String(error));
        dialog.showErrorBox("无限画布启动失败", String(error?.message || error));
        app.exit(1);
    });
