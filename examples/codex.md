# Codex CLI 接入 qinglong-mcp

Codex 的 MCP 配置存放在 `~/.codex/config.toml`（TOML 格式）。

> 为什么示例给的是命令而不是配置文件？
> 因为 Codex 官方推荐用 `codex mcp add` 命令写入——它会**自动生成正确的 TOML 结构**，避免手写时把格式写错（例如 `--env` 顺序不对、环境变量被吞进 args 等坑）。命令与手写配置**完全等价**，二选一即可。

## 方式一：命令行注册（推荐）

注意：`--env` 参数必须放在 `--` **之前**，否则会被当成命令参数吞掉：

```bash
codex mcp add qinglong \
  --env QL_BASE_URL=http://你的服务器IP:5700 \
  --env QL_CLIENT_ID=你的client_id \
  --env QL_CLIENT_SECRET=你的client_secret \
  -- node /你的路径/qinglong-mcp/dist/index.js
```

## 方式二：手写配置文件（等价）

编辑 `~/.codex/config.toml`，追加：

```toml
[mcp_servers.qinglong]
command = "node"
args = ["/你的路径/qinglong-mcp/dist/index.js"]

[mcp_servers.qinglong.env]
QL_BASE_URL = "http://你的服务器IP:5700"
QL_CLIENT_ID = "你的client_id"
QL_CLIENT_SECRET = "你的client_secret"
```

## 验证

```bash
codex mcp list
```

看到 `qinglong ... enabled` 即注册成功。

## 使用

在 Codex 会话中直接说「列出青龙面板的定时任务」。

> 提示：若通过飞书等非交互渠道使用 Codex（无 TTY），交互式工具批准会失败（报 `user cancelled mcp tool call`），可在 `~/.codex/config.toml` 顶部设置 `approval_policy = "never"` 全局免批准，并建议在青龙「应用设置」收窄应用权限作为第二道防线。
