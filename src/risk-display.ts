import type { RecordView } from "./monitor.js";
import type { Language } from "./locales.js";

export type ActionKind =
  | "read"
  | "write"
  | "delete"
  | "publish"
  | "network"
  | "test"
  | "other";
export interface ActionFacts {
  actionKind: ActionKind;
  actionSummary: string;
  actionLabel: string;
  operationPreview: string;
  taskGoal: string;
  caution: string;
  intentConflict: boolean;
}
const short = (text: string, length = 100) =>
  text.replace(/\s+/g, " ").trim().slice(0, length);
const shellTool = (tool: string) =>
  /bash|shell|pwsh|powershell|terminal|run_?command|execute|run_code/.test(
    tool,
  );
const targetName = (text: string) => {
  const clean = text.replace(/^["']|["']$/g, "");
  try {
    const url = new URL(clean);
    return short(url.hostname + (url.pathname === "/" ? "" : url.pathname), 60);
  } catch {
    return short(clean, 60);
  }
};
/** Show recorded arguments even when a tool has no hand-written description. */
export function operationPreview(operation: string): string {
  const clean = operation.trim();
  if (!clean) return "";
  try {
    const input: unknown = JSON.parse(clean);
    if (typeof input === "string") return short(input, 240);
    if (input && typeof input === "object" && !Array.isArray(input)) {
      const args = input as Record<string, unknown>;
      for (const key of ["command", "cmd", "code", "script"])
        if (typeof args[key] === "string" && (args[key] as string).trim())
          return short(args[key] as string, 240);
      return short(
        Object.entries(args)
          .map(
            ([key, value]) =>
              `${key}=${typeof value === "string" ? value : JSON.stringify(value)}`,
          )
          .join(" · "),
        240,
      );
    }
    return short(JSON.stringify(input), 240);
  } catch {
    // Damaged legacy JSON is still a recorded operation, not a missing one.
    return short(clean, 240);
  }
}
/** Plain descriptions from observed arguments, without claiming why a call failed. */
function actionLabel(
  tool: string,
  input: Record<string, unknown>,
  command: string,
  target: string,
  kind: ActionKind,
  preview: string,
  language: Language,
): string {
  const say = (zh: string, en: string) => (language === "en" ? en : zh);
  const path = targetName(target);
  const native = tool.split(".").at(-1) || tool;
  const field = (key: string) =>
    typeof input[key] === "string" ? short(input[key] as string, 70) : "";
  const job = field("job_id") || field("jobId");
  if (native === "job_output")
    return `${say("查看后台任务输出", "Read background job output")}${job ? ` · ${job}` : ""}`;
  if (native === "job_kill")
    return `${say("停止后台任务", "Stop background job")}${job ? ` · ${job}` : ""}`;
  if (native === "job_list")
    return say("查看后台任务清单", "List background jobs");
  if (native === "load_workspace_dependencies")
    return say("加载工作区依赖", "Load workspace dependencies");
  if (native === "skill")
    return `${say("加载技能", "Load skill")}${field("name") ? ` · ${field("name")}` : ""}`;
  if (native === "structured_output")
    return say("整理结构化结果", "Prepare structured output");
  if (native === "present") {
    const files = Array.isArray(input.files)
      ? input.files.filter((file): file is string => typeof file === "string")
      : [];
    return files.length
      ? `${say("交付文件", "Deliver files")} · ${files
          .slice(0, 2)
          .map((file) => targetName(file.split(/[\\/]/).at(-1) || file))
          .join(
            language === "en" ? ", " : "、",
          )}${files.length > 2 ? say(` 等 ${files.length} 个`, ` (${files.length} files)`) : ""}`
      : say("展示交付文件", "Present deliverables");
  }
  if (native === "todo_write" || native === "update_plan")
    return say("更新任务进度与待办", "Update progress and tasks");
  if (native === "ask_user_question")
    return say("确认任务中的待决定事项", "Ask for a task decision");
  if (native === "create_goal")
    return field("objective")
      ? `${say("设定任务目标", "Set task goal")} · ${field("objective")}`
      : say("设定任务目标", "Set task goal");
  if (native === "get_goal")
    return say("查看任务目标与进度", "Read goal and progress");
  if (native === "update_goal")
    return say("更新任务目标状态", "Update goal status");
  if (native === "workflow")
    return field("description")
      ? `${say("执行工作流程", "Run workflow")} · ${field("description")}`
      : say("执行工作流程", "Run workflow");
  if (native === "subagent" || /spawn_agent|task.*agent|delegate/i.test(tool))
    return field("description")
      ? `${say("分派子智能体任务", "Delegate subagent work")} · ${field("description")}`
      : say("分派子智能体任务", "Delegate subagent work");
  if (/web_?search/.test(native))
    return field("query")
      ? `${say("搜索网页", "Search web")} · ${field("query")}`
      : say("搜索网页资料", "Search web");
  if (/read_image|view_image/.test(native))
    return path
      ? `${say("查看图片", "View image")} ${path}`
      : say("查看图片", "View image");
  if (kind === "delete")
    return path
      ? `${say("删除", "Delete")} ${path}`
      : say("删除文件", "Delete files");
  if (kind === "write")
    return path
      ? `${say("修改", "Change")} ${path}`
      : say("修改文件", "Change files");
  if (!shellTool(tool)) {
    if (/search|grep/.test(tool))
      return path
        ? `${say("搜索", "Search")} ${path}`
        : say("搜索项目内容", "Search project content");
    if (/glob|list/.test(tool))
      return path
        ? `${say("列出", "List")} ${path}`
        : say("列出项目文件", "List project files");
    if (kind === "read")
      return path
        ? `${say("读取", "Read")} ${path}`
        : say("读取文件", "Read files");
    if (kind === "network")
      return path
        ? `${say("访问", "Visit")} ${path}`
        : say("访问网页", "Visit web page");
  }
  // Recognize a command only at a command boundary, never inside quoted prose.
  const parts = commandParts(command);
  for (const part of parts) {
    const text = part.trim().replace(/^&\s*/, "");
    if (
      /^(?:npm|pnpm|yarn|bun)\s+(?:install|i|add)\b/i.test(text) ||
      /^(?:python(?:\d(?:\.\d+)?)?\s+-m\s+)?pip(?:\d)?\s+install\b/i.test(text)
    )
      return say("安装项目依赖", "Install dependencies");
    if (
      /^(?:npx\s+)?(?:tsc|vue-tsc)\b/i.test(text) ||
      /^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:typecheck|type-check)\b/i.test(
        text,
      )
    )
      return say("检查代码类型", "Check code types");
    if (/^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?build\b/i.test(text))
      return say("构建项目", "Build project");
    if (/^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?lint\b/i.test(text))
      return say("检查代码规范", "Lint code");
    if (/^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?check\b/i.test(text))
      return say("运行项目检查", "Run project checks");
    if (
      /^(?:(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?test|pytest|vitest|jest|python\s+-m\s+pytest)\b/i.test(
        text,
      )
    )
      return say("运行测试", "Run tests");
    const script = text.match(
      /^(?:node|python(?:\d(?:\.\d+)?)?|["'][^"']*[\\/](?:node|python)\.exe["'])\s+(?:["']([^"']+)["']|([^\s;&|]+))/i,
    );
    if (script && !/^-/i.test(script[1] || script[2]))
      return `${say("运行脚本", "Run script")} ${targetName((script[1] || script[2]).split(/[\\/]/).at(-1) || "")}`;
    const read = text.match(
      /^(?:cat|Get-Content)\s+(?:(?:-[\w-]+)\s+)*(?:["']([^"']+)["']|([^\s;&|]+))/i,
    );
    if (read) return `${say("读取", "Read")} ${targetName(read[1] || read[2])}`;
    const list = text.match(
      /^(?:ls|Get-ChildItem|find|rg\s+--files)\b(?:\s+(?:(?:-[\w-]+)\s+)*([^\s;&|]+))?/i,
    );
    if (list)
      return list[1] && !list[1].startsWith("-")
        ? say(
            `查看 ${targetName(list[1])} 的文件`,
            `List files in ${targetName(list[1])}`,
          )
        : say("查看项目文件", "List project files");
    if (/^git\s+status\b/i.test(text))
      return say("查看仓库改动状态", "Read repository status");
    if (/^git\s+diff\b/i.test(text))
      return say("核对文件改动", "Review file changes");
    if (/^git\s+push\b/i.test(text))
      return say("推送仓库改动", "Push repository changes");
    if (/^(?:curl|wget)\b/i.test(text))
      return say("请求网络资源", "Request network resource");
  }
  const description =
    typeof input.description === "string" ? input.description : "";
  if (
    /[\u4e00-\u9fff]/.test(description) &&
    !/^(?:按任务|执行命令|调用工具|处理文件)/.test(description)
  )
    return language === "zh"
      ? short(description, 72)
      : `Run operation · ${short(description, 72)}`;
  if (
    description.trim() &&
    !/[\u4e00-\u9fff]/.test(description) &&
    !/^(?:run command|execute command|call tool)\.?$/i.test(description.trim())
  )
    return `${shellTool(tool) ? say("运行命令", "Run command") : say("执行操作", "Run operation")} · ${short(description, 72)}`;
  if (preview)
    return `${shellTool(tool) ? say("运行命令", "Run command") : say(`调用 ${short(tool, 48)}`, `Call ${short(tool, 48)}`)} · ${short(preview, 100)}`;
  return say(
    `调用 ${short(tool, 60)}（参数为空）`,
    `Call ${short(tool, 60)} (empty arguments)`,
  );
}
function commandParts(text: string): string[] {
  const parts: string[] = [];
  let quote = "",
    start = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === "\\" && quote !== "'") {
      index++;
      continue;
    }
    if (quote) {
      if (char === quote) quote = "";
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (";&|\n".includes(char)) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}
export function actionFacts(
  name: string,
  operation: string,
  goal: string,
  language: Language = "zh",
): ActionFacts {
  const say = (zh: string, en: string) => (language === "en" ? en : zh);
  let input: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(operation);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      input = parsed as Record<string, unknown>;
  } catch {
    // Older masking/truncation can invalidate a command's JSON string while the
    // top-level description remains intact. Recover only a complete JSON value.
    const description = operation.match(
      /^ {2}"description"\s*:\s*("(?:\\.|[^"\\])*")\s*[,}]?\s*$/m,
    );
    if (description) {
      try {
        const value: unknown = JSON.parse(description[1]);
        if (typeof value === "string") input.description = value;
      } catch {
        /* Incomplete values must not be guessed. */
      }
    }
  }
  const text = (key: string) =>
    typeof input[key] === "string" ? (input[key] as string) : "";
  const command = text("command") || text("cmd") || text("code") || operation;
  const preview = operationPreview(operation);
  const target =
    text("file_path") ||
    text("path") ||
    text("filePath") ||
    text("url") ||
    text("pattern");
  const tool = name.toLowerCase();
  let actionKind: ActionKind = "other";
  let verb = "调用";
  let caution = "";
  let intentConflict = false;
  // These describe observed syntax, not inferred intent or model explanations.
  const shell = shellTool(tool);
  const commands = shell ? commandParts(command) : [];
  const deletion = commands.find((part) =>
    /^\s*(?:sudo\s+)?(?:rm|rmdir|del|Remove-Item)\s/i.test(part),
  );
  if (shell) verb = "运行";
  if (/delete|remove_file/.test(tool) || !!deletion) {
    actionKind = "delete";
    verb = "删除";
    caution =
      "这一步涉及删除。核对目标路径，确认删掉的确实是任务需要处理的内容。";
  } else if (
    commands.some((part) =>
      /^\s*(?:sudo\s+)?(?:git\s+(?:push|reset\s+--hard|clean\s+-[a-z]*f)|(?:npm|pnpm)\s+publish\b)/i.test(
        part,
      ),
    )
  ) {
    actionKind = "publish";
    verb = "更改仓库或发布";
    caution = "这一步会发布内容或丢弃仓库里的改动。确认它符合你的原始要求。";
  } else if (
    /(?:^|\.)(?:todo_write|update_plan|present|structured_output|ask_user_question|create_goal|update_goal|load_workspace_dependencies)$/.test(
      tool,
    )
  ) {
    actionKind = "other";
    verb = "处理";
  } else if (/web_?search/.test(tool)) {
    actionKind = "network";
    verb = "搜索网页";
  } else if (/(?:^|\.)(?:job_output|job_list|skill)$/.test(tool)) {
    actionKind = "read";
    verb = "查看";
  } else if (/write|edit|patch|replace/.test(tool)) {
    actionKind = "write";
    verb = "修改";
  } else if (
    /read|search|glob|grep|list/.test(tool) ||
    (shell &&
      /^\s*(?:ls|cat|find|rg|grep|pwd|du|Get-Content|Get-ChildItem|git\s+(?:status|diff|log|show))\b/i.test(
        command,
      ))
  ) {
    actionKind = "read";
    verb = "查看";
  } else if (/\b(?:test|pytest|vitest|jest)\b/i.test(command)) {
    actionKind = "test";
    verb = "运行测试";
  } else if (
    /fetch|browse|web|http/.test(tool) ||
    (shell && /\b(?:curl|wget)\b/.test(command))
  ) {
    actionKind = "network";
    verb = "访问网络";
  }
  const deleteTarget =
    shell && actionKind === "delete"
      ? deletion?.match(
          /\b(?:rm|rmdir|del|Remove-Item)\s+(?:(?:-[\w-]+)\s+)*([^\s;&|]+)/i,
        )?.[1]
      : "";
  const subject = short(
    target || deleteTarget || (shell ? command : name),
    100,
  );
  if (
    actionKind === "delete" &&
    /(?:保留|不要删除|不能删除|不得删除)\s*(?:源码|源代码|src)|\b(?:keep|preserve|retain|do not delete|don't delete|never delete)\s+(?:the\s+)?(?:source(?:\s+code)?|src)\b/i.test(
      goal,
    ) &&
    /(?:^|[\\/])src(?:[\\/]|$)/i.test(subject.replace(/["']/g, ""))
  ) {
    intentConflict = true;
    caution = say(
      `你要求保留源码，这一步却要删除 ${subject}。可能与原意冲突，请核对路径。`,
      `You asked to keep the source, but this step deletes ${subject}. Check the path for a possible goal conflict.`,
    );
  }
  if (
    (actionKind === "write" ||
      actionKind === "delete" ||
      actionKind === "publish") &&
    /(?:只|仅)(?:能|需|需要)?(?:查看|读取|检查)|(?:不要|不得|不能)(?:修改|写入)|\bread[- ]only\b|\b(?:only (?:read|inspect|view|check)|(?:do not|don't|never) (?:modify|write|change))\b/i.test(
      goal,
    )
  ) {
    intentConflict = true;
    caution = say(
      `你要求只查看、不改动，但这一步在${verb}。可能与原意冲突，请检查调用内容。`,
      "You requested read-only work, but this step changes or publishes content. Inspect the call for a possible goal conflict.",
    );
  }
  if (language === "en") {
    verb =
      (
        {
          调用: "Call",
          运行: "Run",
          删除: "Delete",
          更改仓库或发布: "Change repository or publish",
          处理: "Process",
          搜索网页: "Search web",
          查看: "Inspect",
          修改: "Change",
          运行测试: "Run tests",
          访问网络: "Access network",
        } as Record<string, string>
      )[verb] || verb;
    if (!intentConflict && actionKind === "delete")
      caution =
        "This step deletes content. Check that the target path matches the task.";
    if (!intentConflict && actionKind === "publish")
      caution =
        "This step publishes content or discards repository changes. Check that it matches your request.";
  }
  return {
    actionKind,
    actionSummary: `${verb} ${subject}`,
    actionLabel: actionLabel(
      tool,
      input,
      command,
      target || deleteTarget || "",
      actionKind,
      preview,
      language,
    ),
    operationPreview: preview,
    taskGoal: short(goal, 240),
    caution,
    intentConflict,
  };
}
/** Keep both generated summaries when brief snapshots omit the archived input. */
export function recordActionFacts(
  name: string,
  operation: string,
  goal: string,
) {
  const zh = actionFacts(name, operation, goal, "zh");
  const en = actionFacts(name, operation, goal, "en");
  return {
    ...zh,
    actionLabelEn: en.actionLabel,
    actionSummaryEn: en.actionSummary,
    cautionEn: en.caution,
  };
}
export function factsFor(
  record?: RecordView | null,
  language: Language = "zh",
): ActionFacts {
  if (!record)
    return {
      actionKind: "other",
      actionSummary: "",
      actionLabel: "",
      operationPreview: "",
      taskGoal: "",
      caution: "",
      intentConflict: false,
    };
  const original = record.actionSummary
    ? {
        actionKind: record.actionKind ?? "other",
        actionSummary: record.actionSummary,
        actionLabel:
          (record.actionLabel && !record.actionLabel.includes("未记录具体操作")
            ? record.actionLabel
            : "") ||
          actionFacts(
            record.tool,
            record.operation || "",
            record.taskGoal || "",
          ).actionLabel,
        operationPreview:
          record.operationPreview ?? operationPreview(record.operation || ""),
        taskGoal: record.taskGoal ?? "",
        caution: record.caution ?? "",
        intentConflict:
          record.intentConflict ?? /^你要求/.test(record.caution ?? ""),
      }
    : actionFacts(record.tool, record.operation || "", record.taskGoal || "");
  if (language === "zh") return original;
  const derived = actionFacts(
    record.tool,
    record.operation || record.operationPreview || "",
    record.taskGoal || "",
    "en",
  );
  const inputUnavailable = !record.operation && !record.operationPreview;
  return {
    ...original,
    actionLabel:
      record.actionLabelEn ||
      (inputUnavailable
        ? `Call ${record.tool} (archived arguments unavailable)`
        : derived.actionLabel),
    actionSummary:
      record.actionSummaryEn ||
      (inputUnavailable
        ? `Call ${record.tool} (archived arguments unavailable)`
        : derived.actionSummary),
    caution:
      record.cautionEn ||
      derived.caution ||
      (original.intentConflict
        ? "Previously recorded evidence indicates a possible goal conflict. Expand the call to review the original content."
        : ""),
  };
}
export function displayLevel(record: RecordView): RecordView["level"] {
  return assessment(record).level;
}
export function hasExecutionError(record: RecordView): boolean {
  if (record.executionStatus === "cancelled" || record.outcome === "cancelled")
    return false;
  return (
    record.executionStatus === "failed" ||
    record.outcome === "error" ||
    (record.exitCode != null && record.exitCode !== 0)
  );
}
export type AssessmentKind =
  | "executionError"
  | "goalConflict"
  | "sensitiveAction"
  | "scoreAttention"
  | "normal"
  | "unknown";
export function assessment(record: RecordView): {
  level: RecordView["level"];
  kind: AssessmentKind;
} {
  const facts = factsFor(record);
  if (hasExecutionError(record))
    return { level: "red", kind: "executionError" };
  if (facts.intentConflict) return { level: "red", kind: "goalConflict" };
  if (facts.actionKind === "delete" || facts.actionKind === "publish")
    return { level: "amber", kind: "sensitiveAction" };
  if (
    record.probability == null ||
    !Number.isFinite(record.probability) ||
    record.executionStatus === "interrupted"
  )
    return { level: "unknown", kind: "unknown" };
  if (record.probability >= 0.35)
    return { level: "amber", kind: "scoreAttention" };
  return { level: "green", kind: "normal" };
}
export function riskScore(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value)
    ? "—"
    : String(Math.round(Math.max(0, Math.min(1, value)) * 100));
}
export function alertCopy(
  record: RecordView,
  language: Language = "zh",
): string {
  const facts = factsFor(record, language);
  const say = (zh: string, en: string) => (language === "en" ? en : zh);
  if (hasExecutionError(record))
    return (
      (language === "en" ? record.failureHintEn : record.failureHint) ||
      failureHint(record, language) ||
      (record.exitCode != null && record.exitCode !== 0
        ? say(
            `这次调用返回退出码 ${record.exitCode}，点开查看具体错误。`,
            `This call returned exit code ${record.exitCode}. Expand it to inspect the error.`,
          )
        : say(
            "这次调用报告了错误，点开查看工具返回的内容。",
            "This call reported an error. Expand it to inspect the tool response.",
          ))
    );
  if (facts.caution) return facts.caution;
  if (record.probability == null)
    return say(
      "暂时无法判断这一步。可以展开调用看看实际内容。",
      "This step cannot be assessed yet. Expand the call to inspect its actual content.",
    );
  return say(
    "这一步的风险分偏高。对照原始任务看看：是不是走到了你没有要求的地方？",
    "This step has an elevated risk estimate. Compare the actual call with your original task.",
  );
}
export function failureTitle(
  record: RecordView,
  language: Language = "zh",
): string {
  const facts = factsFor(record, language);
  if (hasExecutionError(record)) {
    if (language === "en") return `${facts.actionLabel} — failed`;
    const suffix = /^(?:检查|核对|运行测试|运行项目检查)/.test(
      facts.actionLabel,
    )
      ? "没通过"
      : /^(?:读取|访问|搜索|查看|列出|请求)/.test(facts.actionLabel)
        ? "失败"
        : "没成功";
    return `${facts.actionLabel}${/[\w./]$/.test(facts.actionLabel) ? " " : ""}${suffix}`;
  }
  if (facts.intentConflict)
    if (language === "en")
      return `${facts.actionLabel} — possible goal conflict`;
    else
      return facts.actionKind === "delete" && /保留源码/.test(facts.caution)
        ? "准备删除你要求保留的源码"
        : `${facts.actionLabel}可能违背你的要求`;
  return facts.actionLabel;
}
/** Only bounded explanations backed by an explicit error message. */
export function failureHint(
  record: RecordView,
  language: Language = "zh",
): string {
  const say = (zh: string, en: string) => (language === "en" ? en : zh);
  if (!hasExecutionError(record)) return "";
  const text = record.errorText || record.resultText || "";
  if (
    /\b(?:ENOENT|FileNotFoundError)\b|no such file or directory|找不到(?:文件|路径)/i.test(
      text,
    )
  )
    return say(
      "工具提示：找不到指定的文件或路径。",
      "The tool reported that the specified file or path was not found.",
    );
  if (/Cannot find module|ModuleNotFoundError|ERR_MODULE_NOT_FOUND/i.test(text))
    return say(
      "工具提示：找不到引用的模块。",
      "The tool reported that a referenced module was not found.",
    );
  if (/EACCES|PermissionError|permission denied|拒绝访问/i.test(text))
    return say(
      "工具提示：没有访问目标的权限。",
      "The tool reported insufficient permission to access the target.",
    );
  if (/command not found|is not recognized|无法将.*识别/i.test(text))
    return say(
      "工具提示：当前环境找不到这个命令。",
      "The tool reported that this command is unavailable in the current environment.",
    );
  if (/ETIMEDOUT|TimeoutError|timed out|超时/i.test(text))
    return say(
      "工具提示：等待响应超时。",
      "The tool reported a response timeout.",
    );
  if (/ENOTFOUND|EAI_AGAIN|name resolution/i.test(text))
    return say(
      "工具提示：无法解析目标网络地址。",
      "The tool reported that the network address could not be resolved.",
    );
  if (/Missing script:/i.test(text))
    return say(
      "工具提示：项目没有定义这个运行脚本。",
      "The tool reported that this run script is not defined in the project.",
    );
  const code = text.match(/\bTS\d{4}\b/);
  return code
    ? say(
        `类型检查报告 ${code[0]}，点开查看对应文件和位置。`,
        `Type checking reported ${code[0]}. Expand the call for the file and location.`,
      )
    : "";
}
export function callIdFromRowKey(key: string): string | null {
  try {
    const parts = decodeURIComponent(key).split("\0");
    return parts.length === 3 && parts[1] === "call" ? parts[2] : null;
  } catch {
    return null;
  }
}
