// 端到端冒烟测试：向 dist/index.js (stdio) 发送 JSON-RPC 请求，
// 走完 initialize -> tools/list -> tools/call(list_envs) -> tools/call(get_system_info)
// 需要先运行 mock 服务器（node scripts/mock-server.mjs）。
// 用法：node scripts/smoke-test.mjs
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const serverPath = path.join(root, "dist", "index.js");

const requests = [
  { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "smoke", version: "0.0.1" } } },
  { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
  { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "list_envs", arguments: {} } },
  { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "get_system_info", arguments: {} } },
  { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "list_crons", arguments: {} } },
];

const child = spawn(process.execPath, [serverPath], {
  env: { ...process.env, QL_BASE_URL: "http://127.0.0.1:18700", QL_CLIENT_ID: "mock", QL_CLIENT_SECRET: "mock" },
  stdio: ["pipe", "pipe", "inherit"],
});

for (const req of requests) {
  child.stdin.write(JSON.stringify(req) + "\n");
}

let buffer = "";
const results = new Map();
let pending = requests.length;

child.stdout.on("data", (chunk) => {
  buffer += chunk.toString();
  let idx;
  while ((idx = buffer.indexOf("\n")) !== -1) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    try {
      const msg = JSON.parse(line);
      results.set(msg.id, msg);
      pending--;
      if (pending === 0) {
        child.kill();
        check();
      }
    } catch {
      /* ignore non-JSON stderr-ish lines */
    }
  }
});

function check() {
  const fail = [];
  const r = (id) => results.get(id);

  const init = r(1);
  if (init?.result?.serverInfo?.name !== "qinglong-mcp") fail.push("initialize 失败");
  const tools = r(2);
  const names = tools?.result?.tools?.map((t) => t.name) ?? [];
  if (names.length < 30) fail.push(`工具数量异常: ${names.length}`);
  const envs = r(3);
  const envText = envs?.result?.content?.[0]?.text ?? "";
  if (!envText.includes("JD_COOKIE")) fail.push("list_envs 未返回 mock 数据");
  const sys = r(4);
  const sysText = sys?.result?.content?.[0]?.text ?? "";
  if (!sysText.includes("2.17.0")) fail.push("get_system_info 未返回版本号");
  const crons = r(5);
  const cronText = crons?.result?.content?.[0]?.text ?? "";
  if (!cronText.includes("sync")) fail.push("list_crons 未返回 mock 数据");

  console.log(`\n工具总数: ${names.length}`);
  console.log(`样例工具: ${names.slice(0, 8).join(", ")} ...`);
  console.log(`list_envs 返回: ${envText.slice(0, 120)}`);
  console.log(`get_system_info 返回: ${sysText.slice(0, 120)}`);

  if (fail.length === 0) {
    console.log("\n✅ 冒烟测试全部通过");
    process.exit(0);
  } else {
    console.log(`\n❌ 失败项: ${fail.join("; ")}`);
    process.exit(1);
  }
}

setTimeout(() => {
  console.error("⏱ 测试超时");
  child.kill();
  process.exit(1);
}, 20000);
