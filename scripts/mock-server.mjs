// 本地开发测试用 mock 青龙服务器：模拟 /open/auth/token 与少量业务端点。
// 启动：node scripts/mock-server.mjs   （监听 18700 端口）
import http from "node:http";

const PORT = 18700;
const TOKEN = "mock-token-abc";

const server = http.createServer((req, res) => {
  res.setHeader("Content-Type", "application/json");
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/open/auth/token") {
    res.end(JSON.stringify({
      code: 200,
      data: {
        token: TOKEN,
        token_type: "Bearer",
        expiration: Math.floor(Date.now() / 1000) + 3600,
      },
    }));
    return;
  }

  if (req.headers.authorization !== `Bearer ${TOKEN}`) {
    res.statusCode = 401;
    res.end(JSON.stringify({ code: 401, message: "unauthorized" }));
    return;
  }

  if (url.pathname === "/open/envs" && req.method === "GET") {
    res.end(JSON.stringify({
      code: 200,
      data: [{ id: 1, name: "JD_COOKIE", value: "pin=test;wskey=abc", remarks: "mock env" }],
    }));
    return;
  }

  if (url.pathname === "/open/system" && req.method === "GET") {
    res.end(JSON.stringify({
      code: 200,
      data: { isInitialized: true, version: "2.17.0", publishTime: 1700000000000, branch: "master" },
    }));
    return;
  }

  if (url.pathname === "/open/crons" && req.method === "GET") {
    res.end(JSON.stringify({
      code: 200,
      data: [{ id: 7, name: "sync", command: "ql task sync.js", schedule: "0 8 * * *", status: 0 }],
    }));
    return;
  }

  res.end(JSON.stringify({ code: 200, data: [] }));
});

server.listen(PORT, () => console.log(`mock qinglong listening on http://127.0.0.1:${PORT}`));
