import type { QinglongClient } from "./client.js";

export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handler: (args: Record<string, any>) => Promise<unknown>;
}

/* ---------- small helpers ---------- */

function pick(args: Record<string, any>, keys: string[]): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of keys) {
    if (args[k] !== undefined) out[k] = args[k];
  }
  return out;
}

function requireIds(args: Record<string, any>): number[] {
  const ids = args.ids;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every((n) => Number.isFinite(n))) {
    throw new Error('Parameter "ids" (array of numbers) is required');
  }
  return ids;
}

const str = (d: string) => ({ type: "string", description: d });
const int = (d: string) => ({ type: "number", description: d });
const strArr = (d: string) => ({ type: "array", items: { type: "string" }, description: d });
const idsSchema = { type: "array", items: { type: "number" }, description: "Array of IDs" };

const noExtra = { additionalProperties: false } as const;

/* ---------- tool definitions ---------- */

export function defineTools(client: QinglongClient): McpTool[] {
  const t: McpTool[] = [];

  /* ===================== Crons ===================== */
  t.push({
    name: "list_crons",
    description:
      "List cron tasks in Qinglong panel. Returns every task with id, name, command, schedule, status etc. Optionally filter with searchValue.",
    inputSchema: {
      type: "object",
      properties: { searchValue: str("Keyword to filter tasks") },
      ...noExtra,
    },
    handler: (a) => client.request("GET", "/open/crons", { query: pick(a, ["searchValue"]) }),
  });

  t.push({
    name: "create_cron",
    description:
      "Create a new cron task. Required: command (e.g. `ql task xxx.js` or any shell command) and schedule (cron expression, e.g. `0 8 * * *`).",
    inputSchema: {
      type: "object",
      properties: {
        command: str("Command to execute (required)"),
        schedule: str("Cron expression, e.g. 0 8 * * * (required)"),
        name: str("Task name (optional, defaults to command)"),
        labels: strArr("Labels for the task"),
        task_before: str("Shell script executed before the task"),
        task_after: str("Shell script executed after the task"),
        extra_schedules: {
          type: "array",
          items: { type: "object" },
          description: "Additional scheduling rules",
        },
      },
      required: ["command", "schedule"],
      ...noExtra,
    },
    handler: (a) => {
      if (!a.command || !a.schedule) throw new Error("command and schedule are required");
      return client.request("POST", "/open/crons", {
        body: pick(a, ["command", "schedule", "name", "labels", "task_before", "task_after", "extra_schedules"]),
      });
    },
  });

  t.push({
    name: "update_cron",
    description:
      "Update an existing cron task by id. Only include the fields you want to change; id is required.",
    inputSchema: {
      type: "object",
      properties: {
        id: int("Cron task id (required)"),
        command: str("New command"),
        schedule: str("New cron expression"),
        name: str("New name"),
        labels: strArr("New labels"),
        task_before: str("Pre-task script"),
        task_after: str("Post-task script"),
      },
      required: ["id"],
      ...noExtra,
    },
    handler: (a) => {
      if (a.id === undefined) throw new Error("id is required");
      return client.request("PUT", "/open/crons", {
        body: pick(a, ["id", "command", "schedule", "name", "labels", "task_before", "task_after"]),
      });
    },
  });

  t.push({
    name: "delete_crons",
    description: "Delete cron tasks by ids. ⚠️ Irreversible.",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("DELETE", "/open/crons", { body: requireIds(a) }),
  });

  t.push({
    name: "run_crons",
    description: "Trigger cron tasks to run immediately (async; use get_cron_log to inspect output).",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("PUT", "/open/crons/run", { body: requireIds(a) }),
  });

  t.push({
    name: "stop_crons",
    description: "Stop running cron tasks by ids.",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("PUT", "/open/crons/stop", { body: requireIds(a) }),
  });

  t.push({
    name: "enable_crons",
    description: "Enable cron tasks by ids (resume scheduling).",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("PUT", "/open/crons/enable", { body: requireIds(a) }),
  });

  t.push({
    name: "disable_crons",
    description: "Disable cron tasks by ids (pause scheduling).",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("PUT", "/open/crons/disable", { body: requireIds(a) }),
  });

  t.push({
    name: "get_cron_log",
    description: "Get the latest execution log of a cron task by id.",
    inputSchema: { type: "object", properties: { id: int("Cron task id (required)") }, required: ["id"], ...noExtra },
    handler: (a) => {
      if (a.id === undefined) throw new Error("id is required");
      return client.request("GET", `/open/crons/${a.id}/log`);
    },
  });

  t.push({
    name: "add_cron_labels",
    description: "Add labels to cron tasks.",
    inputSchema: {
      type: "object",
      properties: { ids: idsSchema, labels: strArr("Labels to add") },
      required: ["ids", "labels"],
      ...noExtra,
    },
    handler: (a) =>
      client.request("POST", "/open/crons/labels", { body: { ids: requireIds(a), labels: a.labels ?? [] } }),
  });

  t.push({
    name: "remove_cron_labels",
    description: "Remove labels from cron tasks.",
    inputSchema: {
      type: "object",
      properties: { ids: idsSchema, labels: strArr("Labels to remove") },
      required: ["ids", "labels"],
      ...noExtra,
    },
    handler: (a) =>
      client.request("DELETE", "/open/crons/labels", { body: { ids: requireIds(a), labels: a.labels ?? [] } }),
  });

  /* ===================== Envs ===================== */
  t.push({
    name: "list_envs",
    description:
      "List environment variables (cookies, credentials etc.) in Qinglong. Optionally filter with searchValue.",
    inputSchema: {
      type: "object",
      properties: { searchValue: str("Keyword to filter env vars by name/remarks") },
      ...noExtra,
    },
    handler: (a) => client.request("GET", "/open/envs", { query: pick(a, ["searchValue"]) }),
  });

  t.push({
    name: "get_env",
    description: "Get a single environment variable by id.",
    inputSchema: { type: "object", properties: { id: int("Env var id (required)") }, required: ["id"], ...noExtra },
    handler: (a) => {
      if (a.id === undefined) throw new Error("id is required");
      return client.request("GET", `/open/envs/${a.id}`);
    },
  });

  t.push({
    name: "create_env",
    description:
      "Create an environment variable. Name must start with a letter/underscore, only letters, digits and underscores allowed.",
    inputSchema: {
      type: "object",
      properties: {
        name: str("Variable name, e.g. JD_COOKIE (required)"),
        value: str("Variable value (required)"),
        remarks: str("Remarks"),
      },
      required: ["name", "value"],
      ...noExtra,
    },
    handler: (a) => {
      if (!a.name || a.value === undefined) throw new Error("name and value are required");
      return client.request("POST", "/open/envs", {
        body: [{ name: a.name, value: String(a.value), ...(a.remarks ? { remarks: a.remarks } : {}) }],
      });
    },
  });

  t.push({
    name: "update_env",
    description: "Update an environment variable (name/value/remarks) by id.",
    inputSchema: {
      type: "object",
      properties: {
        id: int("Env var id (required)"),
        name: str("New name"),
        value: str("New value"),
        remarks: str("New remarks"),
      },
      required: ["id"],
      ...noExtra,
    },
    handler: (a) => {
      if (a.id === undefined) throw new Error("id is required");
      return client.request("PUT", "/open/envs", { body: pick(a, ["id", "name", "value", "remarks"]) });
    },
  });

  t.push({
    name: "delete_envs",
    description: "Delete environment variables by ids. ⚠️ Irreversible.",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("DELETE", "/open/envs", { body: requireIds(a) }),
  });

  t.push({
    name: "enable_envs",
    description: "Enable environment variables by ids.",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("PUT", "/open/envs/enable", { body: requireIds(a) }),
  });

  t.push({
    name: "disable_envs",
    description: "Disable environment variables by ids.",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("PUT", "/open/envs/disable", { body: requireIds(a) }),
  });

  /* ===================== Scripts ===================== */
  t.push({
    name: "list_scripts",
    description: "List script files in Qinglong's script directory.",
    inputSchema: {
      type: "object",
      properties: { path: str("Sub-directory path, optional") },
      ...noExtra,
    },
    handler: (a) => client.request("GET", "/open/scripts", { query: pick(a, ["path"]) }),
  });

  t.push({
    name: "get_script",
    description: "Read a script file's content.",
    inputSchema: {
      type: "object",
      properties: {
        file: str("File name (required)"),
        path: str("Sub-directory path, optional"),
      },
      required: ["file"],
      ...noExtra,
    },
    handler: (a) => {
      if (!a.file) throw new Error("file is required");
      return client.request("GET", "/open/scripts/detail", { query: pick(a, ["path", "file"]) });
    },
  });

  t.push({
    name: "run_script",
    description: "Run a script file directly (ad-hoc execution, not via cron).",
    inputSchema: {
      type: "object",
      properties: {
        filename: str("Script file name, e.g. mytask.js (required)"),
        path: str("Sub-directory path, optional"),
        content: str("Optional inline content to execute instead of file content"),
      },
      required: ["filename"],
      ...noExtra,
    },
    handler: (a) => {
      if (!a.filename) throw new Error("filename is required");
      return client.request("PUT", "/open/scripts/run", { body: pick(a, ["filename", "path", "content"]) });
    },
  });

  t.push({
    name: "save_script",
    description: "Create or overwrite a script file with the given content.",
    inputSchema: {
      type: "object",
      properties: {
        filename: str("File name, e.g. mytask.js (required)"),
        content: str("Full file content (required)"),
        path: str("Sub-directory path, optional"),
      },
      required: ["filename", "content"],
      ...noExtra,
    },
    handler: (a) => {
      if (!a.filename || a.content === undefined) throw new Error("filename and content are required");
      return client.request("PUT", "/open/scripts", { body: pick(a, ["filename", "path", "content"]) });
    },
  });

  t.push({
    name: "delete_script",
    description: "Delete a script file. ⚠️ Irreversible.",
    inputSchema: {
      type: "object",
      properties: { filename: str("File name (required)"), path: str("Sub-directory path, optional") },
      required: ["filename"],
      ...noExtra,
    },
    handler: (a) => {
      if (!a.filename) throw new Error("filename is required");
      return client.request("DELETE", "/open/scripts", { body: pick(a, ["filename", "path"]) });
    },
  });

  /* ===================== Subscriptions ===================== */
  t.push({
    name: "list_subscriptions",
    description: "List repository subscriptions in Qinglong.",
    inputSchema: {
      type: "object",
      properties: { searchValue: str("Keyword filter") },
      ...noExtra,
    },
    handler: (a) => client.request("GET", "/open/subscriptions", { query: pick(a, ["searchValue"]) }),
  });

  t.push({
    name: "create_subscription",
    description:
      "Create a repository subscription. Required: url (git/http repo URL). type defaults to public-repo, schedule_type defaults to cron.",
    inputSchema: {
      type: "object",
      properties: {
        url: str("Repository URL, e.g. https://github.com/user/repo.git (required)"),
        type: str("Subscription type, e.g. public-repo / private-repo"),
        schedule_type: str("Schedule type: cron (default) or interval"),
        schedule: str("Cron expression when schedule_type=cron"),
        name: str("Subscription name"),
        alias: str("Alias"),
        whitelist: str("Whitelist patterns"),
        blacklist: str("Blacklist patterns"),
        branch: str("Git branch"),
        autoAddCron: { type: "boolean", description: "Auto add scripts as cron tasks" },
        autoDelCron: { type: "boolean", description: "Auto remove cron tasks when script removed" },
      },
      required: ["url"],
      ...noExtra,
    },
    handler: (a) => {
      if (!a.url) throw new Error("url is required");
      const body = pick(a, [
        "url",
        "type",
        "schedule_type",
        "schedule",
        "name",
        "alias",
        "whitelist",
        "blacklist",
        "branch",
        "autoAddCron",
        "autoDelCron",
      ]);
      return client.request("POST", "/open/subscriptions", { body });
    },
  });

  t.push({
    name: "run_subscriptions",
    description: "Pull/run repository subscriptions by ids.",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("PUT", "/open/subscriptions/run", { body: requireIds(a) }),
  });

  t.push({
    name: "stop_subscriptions",
    description: "Stop running subscriptions by ids.",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("PUT", "/open/subscriptions/stop", { body: requireIds(a) }),
  });

  t.push({
    name: "enable_subscriptions",
    description: "Enable subscriptions by ids.",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("PUT", "/open/subscriptions/enable", { body: requireIds(a) }),
  });

  t.push({
    name: "disable_subscriptions",
    description: "Disable subscriptions by ids.",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("PUT", "/open/subscriptions/disable", { body: requireIds(a) }),
  });

  t.push({
    name: "get_subscription_log",
    description: "Get the latest log of a subscription by id.",
    inputSchema: {
      type: "object",
      properties: { id: int("Subscription id (required)") },
      required: ["id"],
      ...noExtra,
    },
    handler: (a) => {
      if (a.id === undefined) throw new Error("id is required");
      return client.request("GET", `/open/subscriptions/${a.id}/log`);
    },
  });

  /* ===================== System ===================== */
  t.push({
    name: "get_system_info",
    description: "Get Qinglong system info: version, init state, branch, changelog.",
    inputSchema: { type: "object", properties: {}, ...noExtra },
    handler: () => client.request("GET", "/open/system"),
  });

  t.push({
    name: "send_notification",
    description:
      "Send a notification through Qinglong's notification system (Server酱/PushPlus/Bark/Telegram/钉钉/企业微信/邮件 etc.). Provide notificationInfo with a \"type\" matching the configured channel and its keys, e.g. {\"type\":\"serverChan\",\"serverChanKey\":\"SCxxx\"}; omit to use system default channel.",
    inputSchema: {
      type: "object",
      properties: {
        title: str("Notification title (required)"),
        content: str("Notification content (required)"),
        notificationInfo: {
          type: "object",
          description: 'Channel config, e.g. {"type":"bark","barkPush":"devicekey"}',
        },
      },
      required: ["title", "content"],
      ...noExtra,
    },
    handler: (a) => {
      if (!a.title || a.content === undefined) throw new Error("title and content are required");
      return client.request("PUT", "/open/system/notify", {
        body: {
          title: a.title,
          content: a.content,
          ...(a.notificationInfo ? { notificationInfo: a.notificationInfo } : {}),
        },
      });
    },
  });

  t.push({
    name: "run_command",
    description:
      "⚠️ DANGEROUS: execute an arbitrary shell command on the Qinglong server (host shell, not container-shell restricted). Only for advanced use; prefer dedicated tools (run_crons / run_script) when possible.",
    inputSchema: {
      type: "object",
      properties: { command: str("Shell command to execute (required)") },
      required: ["command"],
      ...noExtra,
    },
    handler: (a) => {
      if (!a.command) throw new Error("command is required");
      return client.request("PUT", "/open/system/command-run", { body: { command: a.command } });
    },
  });

  t.push({
    name: "stop_command",
    description: "Stop a running command on the Qinglong server by pid (or command text).",
    inputSchema: {
      type: "object",
      properties: { pid: int("Process id from run_command response header QL-Task-Pid"), command: str("Command text") },
      ...noExtra,
    },
    handler: (a) => {
      if (a.pid === undefined && !a.command) throw new Error("Provide pid or command");
      return client.request("PUT", "/open/system/command-stop", { body: pick(a, ["pid", "command"]) });
    },
  });

  /* ===================== Logs ===================== */
  t.push({
    name: "list_logs",
    description: "List accessible log files on the Qinglong server.",
    inputSchema: { type: "object", properties: {}, ...noExtra },
    handler: () => client.request("GET", "/open/logs"),
  });

  t.push({
    name: "get_log",
    description: "Read a log file's content by path/file.",
    inputSchema: {
      type: "object",
      properties: { path: str("Log path/directory"), file: str("Log file name") },
      ...noExtra,
    },
    handler: (a) => {
      if (!a.path && !a.file) throw new Error("Provide path and/or file");
      return client.request("GET", "/open/logs/detail", { query: pick(a, ["path", "file"]) });
    },
  });

  /* ===================== Configs ===================== */
  t.push({
    name: "list_configs",
    description: "List Qinglong config files (config.sh, auth.json etc.).",
    inputSchema: { type: "object", properties: {}, ...noExtra },
    handler: () => client.request("GET", "/open/configs/files"),
  });

  t.push({
    name: "get_config",
    description: "Read a config file's content by path.",
    inputSchema: {
      type: "object",
      properties: { path: str("Config file path, e.g. config/config.sh (required)") },
      required: ["path"],
      ...noExtra,
    },
    handler: (a) => {
      if (!a.path) throw new Error("path is required");
      return client.request("GET", "/open/configs/detail", { query: { path: a.path } });
    },
  });

  t.push({
    name: "save_config",
    description: "Save (create/overwrite) a config file. ⚠️ Can change panel behavior.",
    inputSchema: {
      type: "object",
      properties: {
        name: str("File name (required)"),
        content: str("File content (required)"),
      },
      required: ["name", "content"],
      ...noExtra,
    },
    handler: (a) => {
      if (!a.name || a.content === undefined) throw new Error("name and content are required");
      return client.request("POST", "/open/configs/save", { body: { name: a.name, content: a.content } });
    },
  });

  /* ===================== Dependencies ===================== */
  t.push({
    name: "list_dependencies",
    description: "List installed dependencies (node/python/linux packages).",
    inputSchema: { type: "object", properties: {}, ...noExtra },
    handler: () => client.request("GET", "/open/dependencies"),
  });

  t.push({
    name: "create_dependencies",
    description:
      "Install dependencies. type: 1 = node, 2 = python, 3 = linux. Accepts a single dependency or an array (envs / items).",
    inputSchema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            properties: { name: str("Package name"), type: int("1=node 2=python 3=linux"), remark: str("Remark") },
            required: ["name", "type"],
          },
          description: "Array of dependencies",
        },
        name: str("Package name (when installing a single dependency)"),
        type: int("1=node 2=python 3=linux (when installing a single dependency)"),
        remark: str("Remark (single dependency)"),
      },
      ...noExtra,
    },
    handler: (a) => {
      const items = Array.isArray(a.items)
        ? a.items
        : a.name && a.type !== undefined
          ? [{ name: a.name, type: a.type, ...(a.remark ? { remark: a.remark } : {}) }]
          : null;
      if (!items) throw new Error('Provide "items" array, or name+type for a single dependency');
      return client.request("POST", "/open/dependencies", { body: items });
    },
  });

  t.push({
    name: "delete_dependencies",
    description: "Delete installed dependencies by ids. ⚠️ Irreversible.",
    inputSchema: { type: "object", properties: { ids: idsSchema }, required: ["ids"], ...noExtra },
    handler: (a) => client.request("DELETE", "/open/dependencies", { body: requireIds(a) }),
  });

  return t;
}
