// 构建桌面版资源：director-desk → web → canvas-agent，连同 canvas-proxy 复制到 desktop/bundle。
// 不能叫 app：electron-builder 关闭 asar 后会把应用代码放在 resources/app，同名会冲突。
import { spawnSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bundle = join(root, "desktop/bundle");
// 打包时用不到的开发依赖，体积大且与运行无关
const SKIP_MODULES = new Set(["typescript", "tsx", "@types", "@esbuild", "esbuild"]);

function run(dir, command, args) {
    console.log(`\x1b[36m> ${command} ${args.join(" ")}\x1b[0m  (${dir})`);
    // Windows 上 npm 是 .cmd，必须经过 shell；node 直接执行，避免路径被 shell 再解析一次
    const shell = process.platform === "win32" && command === "npm";
    const result = spawnSync(command, args, { cwd: join(root, dir), stdio: "inherit", shell });
    if (result.status !== 0) process.exit(result.status ?? 1);
}

// 导演台输出到 web/public/director-desk，必须先于 web 构建；直接调 vite，跳过它的 tsc -b 类型检查
run("director-desk", process.execPath, [join(root, "director-desk/node_modules/vite/bin/vite.js"), "build"]);
run("web", "npm", ["run", "build"]);
run("canvas-agent", "npm", ["run", "build"]);

rmSync(bundle, { recursive: true, force: true });
cpSync(join(root, "web/dist"), join(bundle, "web"), { recursive: true });
cpSync(join(root, "canvas-proxy/index.js"), join(bundle, "canvas-proxy/index.js"));
cpSync(join(root, "canvas-proxy/package.json"), join(bundle, "canvas-proxy/package.json"));
cpSync(join(root, "canvas-agent"), join(bundle, "canvas-agent"), {
    recursive: true,
    filter: (src) => {
        const parts = relative(join(root, "canvas-agent"), src).split(sep);
        if (parts[0] === "src" || parts[0].endsWith(".tsbuildinfo")) return false;
        // .bin 里是符号链接，cpSync 会复制成指向本机开发目录的绝对路径，签名校验会因此失败；
        // Agent 用 require.resolve 定位 Codex，不经过 .bin
        if (parts[0] === "node_modules" && parts[1] === ".bin") return false;
        return !(parts[0] === "node_modules" && SKIP_MODULES.has(parts[1]));
    },
});
console.log(`\n桌面资源已生成：${bundle}`);
