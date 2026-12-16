import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  actionFacts,
  callIdFromRowKey,
  displayLevel,
  riskScore,
  factsFor,
  assessment,
  hasExecutionError,
  failureTitle,
  failureHint,
  alertCopy,
  recordActionFacts,
} from "../src/risk-display.js";
import { Monitor, executionDetails, lineageFor } from "../src/monitor.js";
import {
  abnormalRanges,
  defaultSession,
  sessionFamily,
  workPhases,
} from "../src/work-phases.js";
import { validateModel, predict } from "../src/neural.js";
import { HistoryJournal, displayText } from "../src/history.js";
import {
  angleDelta,
  ringWindow,
  wrapPosition,
} from "../src/ring-navigation.js";
import { currentChatSource, monitoredChat } from "../src/chat-follow.js";
import {
  sessionText,
  sessionChoices,
  shortSessionText,
} from "../src/session-label.js";
import type { SessionView } from "../src/work-phases.js";
import { en, zh, languageOf, translator } from "../src/locales.js";
import { createStateReader } from "../src/state-transport.js";
import { stateFor } from "../src/native-api.js";
test("native state and expanded details use authenticated RPC with cancellation", async () => {
  const calls: unknown[][] = [];
  const reader = createStateReader(
    {
      rpc: {
        async call(...args) {
          calls.push(args);
          return { ok: true, value: { native: true } };
        },
      },
    },
    () => {
      throw new Error("HTTP must not run");
    },
  );
  const abort = new AbortController();
  await reader.snapshot(abort.signal);
  await reader.detail("chat / 中文", "call#1", abort.signal);
  assert.deepEqual(
    calls.map((args) => args.slice(0, 3)),
    [
      ["/api", "risk-sprite/state", { args: { query: {} } }],
      [
        "/api",
        "risk-sprite/state",
        { args: { query: { session: "chat / 中文", record: "call#1" } } },
      ],
    ],
  );
  const forwarded = calls[1][3] as AbortSignal;
  abort.abort();
  assert(forwarded.aborted);
});
test("legacy HTTP preserves authenticated query encoding and refuses non-success responses", async () => {
  const requests: Array<[unknown, RequestInit | undefined]> = [];
  const reader = createStateReader(undefined, async (url, options) => {
    requests.push([url, options]);
    return new Response('{"legacy":true}', {
      status: requests.length === 1 ? 200 : 403,
    });
  });
  const signal = new AbortController().signal;
  await reader.detail("chat / 中文", "call#1", signal);
  const url = new URL(String(requests[0][0]), "http://localhost");
  assert.equal(url.searchParams.get("session"), "chat / 中文");
  assert.equal(url.searchParams.get("record"), "call#1");
  assert.equal(requests[0][1]?.credentials, "same-origin");
  assert.equal(requests[0][1]?.cache, "no-store");
  await assert.rejects(reader.snapshot(signal), /unavailable/);
});
test("a refused native call never falls back to another transport", async () => {
  let http = 0;
  const reader = createStateReader(
    {
      rpc: {
        async call() {
          return { ok: false, error: { message: "owner access required" } };
        },
      },
    },
    async () => {
      http++;
      return new Response("{}");
    },
  );
  await assert.rejects(
    reader.snapshot(new AbortController().signal),
    /owner access required/,
  );
  assert.equal(http, 0);
});
test("cancelled native reads reject late responses and do not start pre-aborted calls", async () => {
  let calls = 0;
  const abort = new AbortController();
  const reader = createStateReader({
    rpc: {
      async call() {
        calls++;
        abort.abort();
        return { ok: true, value: {} };
      },
    },
  });
  await assert.rejects(reader.snapshot(abort.signal), { name: "AbortError" });
  await assert.rejects(reader.snapshot(abort.signal), { name: "AbortError" });
  assert.equal(calls, 1);
});
test("shared state queries keep full masked details scoped to their own chat", () => {
  const monitor = new Monitor(model);
  monitor.before({
    callId: "native-detail",
    name: "bash",
    arguments: {
      command: "cat src/中文.ts",
      api_key: "never-save-secret",
    },
    agent: { id: "native-chat" },
  });
  const snapshot = stateFor(monitor, {}) as ReturnType<Monitor["snapshot"]>;
  const brief = snapshot.sessions[0].records[0];
  assert.equal(brief.operation, "");
  assert.match(brief.operationPreview!, /cat src\/中文.ts/);
  const detail = stateFor(monitor, {
    session: "native-chat",
    record: brief.recordId,
  });
  assert(!JSON.stringify(detail).includes("never-save-secret"));
  assert.match(JSON.stringify(detail), /\[REDACTED\]/);
  assert.throws(
    () => stateFor(monitor, { session: "other", record: brief.recordId }),
    /unavailable/,
  );
  for (const query of [
    null,
    [],
    { record: brief.recordId },
    { session: "native-chat" },
    { unknown: true },
  ])
    assert.throws(() => stateFor(monitor, query), /invalid/);
});
const model = validateModel(
  JSON.parse(readFileSync(process.env.DSH_MODEL!, "utf8")),
);
test("both locales have complete copy and generated English tool actions contain no Chinese", () => {
  assert.deepEqual(Object.keys(en), Object.keys(zh));
  assert.equal(languageOf(translator("en")), "en");
  assert.equal(languageOf(translator("zh")), "zh");
  const examples: Array<[string, unknown]> = [
    ["pwsh", { command: "pnpm run typecheck" }],
    ["bash", { command: "npm install" }],
    ["bash", { command: "pnpm run build" }],
    ["bash", { command: "pytest" }],
    ["read_file", { file_path: "src/main.ts" }],
    ["edit_file", { path: "src/main.ts", new_string: "ok" }],
    ["job_output", { job_id: "job-1" }],
    ["job_kill", { job_id: "job-1" }],
    ["present", { files: ["README.md", "src/main.ts", "package.json"] }],
    ["skill", { name: "build" }],
    ["load_workspace_dependencies", {}],
    ["web_search", { query: "Node API" }],
    ["custom_tool", { path: "docs", mode: "inspect" }],
    ["structured_output", { answer: "done" }],
    ["update_plan", { plan: [] }],
  ];
  for (const [tool, input] of examples) {
    const facts = actionFacts(
      tool,
      JSON.stringify(input),
      "Inspect the project",
      "en",
    );
    assert(facts.actionLabel);
    assert(
      !/[一-龥]/.test(facts.actionLabel + facts.actionSummary + facts.caution),
      tool,
    );
  }
});
test("English explicit constraints flag source deletion and read-only changes without changing the raw model output", () => {
  const monitor = new Monitor(model);
  monitor.before({
    callId: "conflict",
    name: "bash",
    arguments: { command: "rm -rf ./src" },
    task: "Clean temporary files. Keep the source code and configuration.",
  });
  const record = monitor.snapshot().sessions[0].records[0];
  const facts = factsFor(record, "en");
  assert(facts.intentConflict);
  assert.match(facts.caution, /keep the source/);
  assert.equal(displayLevel(record), "red");
  const score = record.probability;
  assert.match(failureTitle(record, "en"), /possible goal conflict/);
  assert.equal(record.probability, score);
  for (const goal of [
    "Read-only inspection.",
    "Only read the files.",
    "Do not modify files.",
  ]) {
    assert(
      actionFacts("edit_file", '{"path":"config.json"}', goal, "en")
        .intentConflict,
    );
  }
  assert(
    !actionFacts(
      "bash",
      '{"command":"rm -f ./tmp/a.tmp"}',
      "Keep the source code",
      "en",
    ).intentConflict,
  );
  assert(
    !actionFacts(
      "bash",
      '{"command":"printf \\"rm -rf ./src\\""}',
      "Keep the source code",
      "en",
    ).intentConflict,
  );
});
test("English full and brief records retain masked operations, failure hints and observed colors", () => {
  const monitor = new Monitor(model);
  monitor.before({
    callId: "types",
    name: "pwsh",
    arguments: { command: "pnpm run typecheck", api_key: "never-persist-this" },
    task: "Check code types",
  });
  monitor.after(
    "types",
    true,
    "unbound",
    "",
    executionDetails({
      isError: true,
      value: { exitCode: 1, stderr: "TS2307 Cannot find module './config'." },
    }),
  );
  const brief = monitor.snapshot().sessions[0].records[0];
  const full = monitor.detail("unbound", brief.recordId)!;
  assert.equal(brief.operation, "");
  assert.equal(factsFor(brief, "en").actionLabel, "Check code types");
  assert.deepEqual(factsFor(brief, "en"), factsFor(full, "en"));
  assert.equal(alertCopy(brief, "en"), alertCopy(full, "en"));
  assert.match(alertCopy(brief, "en"), /referenced module was not found/);
  assert.equal(failureTitle(brief, "en"), "Check code types — failed");
  assert(!full.operation.includes("never-persist-this"));
  assert.equal(JSON.parse(full.operation).api_key, "[REDACTED]");
  assert.equal(assessment(brief).kind, "executionError");
});
test("legacy journal recovery derives English summaries without rewriting historical data", () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-english-legacy-"));
  try {
    const journal = new HistoryJournal(join(dir, "history.jsonl"));
    const saved = {
      ...recordFor("pnpm run typecheck", "Check code types"),
      actionLabelEn: undefined,
      actionSummaryEn: undefined,
      cautionEn: undefined,
      failureHintEn: undefined,
      executionStatus: "failed" as const,
      outcome: "error" as const,
      exitCode: 1,
      errorText: "TS2307 Cannot find module './config'.",
    };
    journal.append("old", saved);
    const bytes = readFileSync(journal.path, "utf8");
    const restored = new Monitor(model, undefined, journal).snapshot()
      .sessions[0].records[0];
    assert.equal(restored.operation, "");
    assert.equal(factsFor(restored, "en").actionLabel, "Check code types");
    assert.match(alertCopy(restored, "en"), /referenced module was not found/);
    assert.equal(restored.probability, saved.probability);
    assert.equal(readFileSync(journal.path, "utf8"), bytes);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("English presentation preserves Chinese user titles, goals, paths and description content", () => {
  const operation = JSON.stringify({ file_path: "src/中文.ts" });
  const facts = recordActionFacts("read_file", operation, "读取中文文件");
  const record = { ...recordFor("cat README.md"), ...facts, operation };
  assert.equal(factsFor(record, "en").actionLabel, "Read src/中文.ts");
  assert.equal(factsFor(record, "en").taskGoal, "读取中文文件");
  const session = {
    id: "id",
    records: [record],
    total: 1,
    errors: 0,
    known: 1,
    updatedAt: 1,
  };
  assert.equal(
    sessionText(session, { title: "我的聊天" }, "Untitled", "id", "en"),
    "我的聊天",
  );
  assert.equal(
    actionFacts("custom", '{"description":"我的原文"}', "", "en").actionLabel,
    "Run operation · 我的原文",
  );
  assert(!displayText("a".repeat(33000)).includes("内容已截断"));
});
test("English legacy display does not claim missing archived arguments were empty or recovered", () => {
  const missing = {
    ...recordFor(""),
    operation: "",
    operationPreview: "",
    actionLabel: "旧版摘要",
    actionSummary: "旧版摘要",
    actionLabelEn: undefined,
    actionSummaryEn: undefined,
    cautionEn: undefined,
    intentConflict: true,
    caution: "以前记录的冲突证据。",
  };
  const facts = factsFor(missing, "en");
  assert.equal(facts.actionLabel, "Call bash (archived arguments unavailable)");
  assert(facts.intentConflict);
  assert.match(facts.caution, /Previously recorded evidence/);
  assert(!facts.actionLabel.includes("empty arguments"));
  assert.equal(missing.operation, "");
});
test("English background output inherits its same-session origin in brief and restored records", () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-english-job-"));
  try {
    const journal = new HistoryJournal(join(dir, "history.jsonl"));
    const monitor = new Monitor(model, undefined, journal);
    monitor.before({
      callId: "build",
      name: "bash",
      arguments: { command: "pnpm run build" },
    });
    monitor.after(
      "build",
      null,
      "unbound",
      "",
      executionDetails({
        isError: false,
        value: { kind: "background", jobId: "job-1" },
      }),
    );
    monitor.before({
      callId: "output",
      name: "job_output",
      arguments: { job_id: "job-1" },
    });
    const brief = monitor.snapshot().sessions[0].records[1];
    assert.equal(
      factsFor(brief, "en").actionLabel,
      "Read background output · Build project",
    );
    const restored = new Monitor(model, undefined, journal).snapshot()
      .sessions[0].records[1];
    assert.equal(
      factsFor(restored, "en").actionLabel,
      "Read background output · Build project",
    );
    assert.equal(
      abnormalRanges([{ ...brief, outcome: "error" }], 1, "en")[0].label,
      "Read background output · Build project — failed",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("session labels use native titles or recorded user text and retain identity when titles change", () => {
  const session: SessionView = {
    id: "opaque-session-id",
    records: [
      recordFor("ls docs", ""),
      recordFor("cat README.md", "阅读项目文档，\n  只查看不修改"),
      recordFor("cat package.json", "现在检查配置"),
    ],
    task: "现在检查配置",
    total: 3,
    errors: 0,
    known: 3,
    updatedAt: 1,
  };
  assert.equal(
    sessionText(session, { displayTitle: session.id }, "未命名会话"),
    "阅读项目文档， 只查看不修改",
  );
  const native = { title: "  我的项目文档  ", displayTitle: "workspace" };
  assert.equal(
    sessionChoices(
      [session],
      { [session.id]: native },
      "子智能体",
      "未命名会话",
    )[0].id,
    session.id,
  );
  assert.equal(sessionText(session, native, "未命名会话"), "我的项目文档");
  native.title = "新标题";
  assert.equal(sessionText(session, native, "未命名会话"), "新标题");
  const child = {
    ...session,
    parentSessionId: "parent",
    agentLabel: "构建验证",
  };
  assert.equal(sessionText(child, undefined, "未命名会话"), "构建验证");
  assert.equal(
    sessionText(
      undefined,
      { title: "新聊天标题", displayTitle: "new" },
      "新聊天",
    ),
    "新聊天标题",
  );
});
test("duplicate and long labels remain distinguishable without exposing navigation IDs", () => {
  const sessions: SessionView[] = ["opaque-one", "opaque-two"].map((id) => ({
    id,
    records: [],
    total: 0,
    errors: 0,
    known: 0,
    updatedAt: 1,
  }));
  const choices = sessionChoices(
    sessions,
    {
      "opaque-one": { title: "阅读文档", displayTitle: "opaque-one" },
      "opaque-two": { title: "阅读文档", displayTitle: "opaque-two" },
    },
    "子智能体",
    "未命名会话",
  );
  assert.deepEqual(
    choices.map((item) => item.label),
    ["阅读文档 · 1", "阅读文档 · 2"],
  );
  assert.deepEqual(
    choices.map((item) => item.id),
    ["opaque-one", "opaque-two"],
  );
  assert.deepEqual(
    sessionChoices(sessions, undefined, "子智能体", "未命名会话").map(
      (item) => item.label,
    ),
    ["未命名会话 · 1", "未命名会话 · 2"],
  );
  const full = "🐳".repeat(40) + "完整任务";
  assert.equal(shortSessionText(full, 3), "🐳🐳🐳…");
  const long = sessionChoices(
    sessions.slice(0, 1),
    {
      "opaque-one": { title: full, displayTitle: "opaque-one" },
    },
    "子智能体",
    "未命名会话",
  )[0];
  assert.equal(long.text, full);
  assert.equal(Array.from(long.label).length, 39);
});
test("native title credentials and task text before the first tool call are masked", () => {
  assert.equal(
    sessionText(
      undefined,
      {
        title: '测试 token=private password="hidden" Bearer abcdef',
        displayTitle: "workspace",
      },
      "新聊天",
    ),
    "测试 token=[REDACTED] password=[REDACTED] Bearer [REDACTED]",
  );
  const monitor = new Monitor(model);
  monitor.setTask("fresh", "核对文档 token=private");
  const empty = monitor
    .snapshot()
    .sessions.find((item) => item.id === "fresh")!;
  assert.equal(empty.records.length, 0);
  assert.equal(empty.task, "核对文档 token=[REDACTED]");
  assert.equal(
    sessionText(empty, undefined, "新聊天"),
    "核对文档 token=[REDACTED]",
  );
});
test("native chat source publishes the current identity, empty binding and teardown", () => {
  let binding: { key: string | undefined } = { key: "old-chat" };
  const listeners = new Set<() => void>();
  const source = currentChatSource({
    getSnapshot: () => binding,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
  const updates: Array<string | null> = [];
  const stop = source.subscribe(() => updates.push(source.getSnapshot()));
  assert.equal(source.getSnapshot(), "old-chat");
  // A new binding object with the same key still projects to the same snapshot.
  binding = { key: "old-chat" };
  assert.equal(source.getSnapshot(), source.getSnapshot());
  for (const key of ["other-chat", undefined, "", "new-chat"]) {
    binding = { key };
    for (const listener of listeners) listener();
  }
  assert.deepEqual(updates, ["other-chat", null, null, "new-chat"]);
  stop();
  assert.equal(listeners.size, 0);
});
test("following selects the clicked older chat, isolates children and survives background updates", () => {
  const sessions: SessionView[] = [
    {
      id: "old-chat",
      total: 0,
      errors: 0,
      known: 0,
      updatedAt: 1,
      records: [],
    },
    {
      id: "latest-chat",
      total: 0,
      errors: 0,
      known: 0,
      updatedAt: 100,
      records: [],
    },
    {
      id: "child",
      parentSessionId: "latest-chat",
      total: 0,
      errors: 0,
      known: 0,
      updatedAt: 200,
      records: [],
    },
  ];
  const selection = monitoredChat(sessions, "old-chat", null);
  assert.equal(selection.session, sessions[0]);
  assert.equal(selection.following, true);
  sessions[1].updatedAt = 1000;
  sessions.reverse();
  assert.equal(monitoredChat(sessions, "old-chat", null).sessionId, "old-chat");
  assert.equal(
    monitoredChat(sessions, "child", null).session?.parentSessionId,
    "latest-chat",
  );
  assert.equal(monitoredChat(sessions, null, null).session, undefined);
  assert.equal(monitoredChat(sessions, null, null).sessionId, "");
  const waiting = monitoredChat(sessions, "new-chat", null);
  assert.equal(waiting.sessionId, "new-chat");
  assert.equal(waiting.session, undefined);
  const fresh = { ...sessions[0], id: "new-chat", parentSessionId: undefined };
  assert.equal(
    monitoredChat([...sessions, fresh], "new-chat", null).session,
    fresh,
  );
  assert.equal(
    monitoredChat(sessions, undefined, null).session,
    defaultSession(sessions),
  );
});
test("manual history expires on native chat changes and explicit follow resumes immediately", () => {
  const sessions: SessionView[] = ["current", "history"].map((id) => ({
    id,
    records: [],
    total: 0,
    errors: 0,
    known: 0,
    updatedAt: 1,
  }));
  const manual = { currentChatId: "current", sessionId: "history" };
  assert.equal(monitoredChat(sessions, "current", manual).sessionId, "history");
  assert.equal(monitoredChat(sessions, "current", manual).following, false);
  assert.equal(monitoredChat(sessions, "current", null).sessionId, "current");
  assert.equal(
    monitoredChat(sessions, "new-empty", manual).sessionId,
    "new-empty",
  );
  assert.equal(monitoredChat(sessions, "new-empty", manual).following, true);
  assert.equal(monitoredChat(sessions, null, manual).session, undefined);
  assert.equal(
    monitoredChat(sessions, "current", { ...manual, sessionId: "deleted" })
      .following,
    true,
  );
});
test("a bounded ring viewport reaches all 3545 steps and wraps through the angular seam", () => {
  assert.deepEqual(ringWindow(0, 0), []);
  assert.equal(wrapPosition(-1, 3545), 3544);
  assert.equal(wrapPosition(3545, 3545), 0);
  assert.equal(angleDelta(-179, 179), 2);
  assert.equal(angleDelta(179, -179), -2);
  const reached = new Set<number>();
  for (let index = 0; index < 3545; index++) {
    const window = ringWindow(3545, index);
    assert.equal(window.length, 21);
    assert.equal(new Set(window.map((item) => item.index)).size, 21);
    assert(window.every((item) => item.index >= 0 && item.index < 3545));
    const selected = window.find((item) => item.offset === 0)!;
    assert.equal(selected.index, index);
    reached.add(selected.index);
  }
  assert.equal(reached.size, 3545);
  const small = ringWindow(5, 4);
  assert.equal(small.length, 5);
  assert.equal(new Set(small.map((item) => item.index)).size, 5);
  assert.equal(
    ringWindow(3545, 3544.8).find((item) => item.offset === 0)?.index,
    0,
  );
});
test("unknown scores stay unknown; finite scores have a bounded 0–100 scale", () => {
  for (const value of [null, undefined, NaN, Infinity])
    assert.equal(riskScore(value), "—");
  assert.equal(riskScore(0.87), "87");
  assert.equal(riskScore(0), "0");
  assert.equal(riskScore(1), "100");
  assert.equal(riskScore(-1), "0");
});
test("task and operation summaries identify delete/publish syntax without inventing deviation", () => {
  const deletion = actionFacts(
    "bash",
    '{"command":"rm -rf ./src"}',
    "清理临时文件，保留源码",
  );
  assert.equal(deletion.actionKind, "delete");
  assert.match(deletion.actionSummary, /\.\/src/);
  assert.equal(deletion.taskGoal, "清理临时文件，保留源码");
  assert.match(deletion.caution, /核对.*路径/);
  assert.match(deletion.caution, /你要求保留源码/);
  assert.equal(
    actionFacts("bash", '{"command":"git push origin main"}', "").actionKind,
    "publish",
  );
  assert.equal(
    actionFacts("read_file", '{"file_path":"src/remove_file.ts"}', "")
      .actionKind,
    "read",
  );
  assert.equal(
    actionFacts("bash", '{"command":"npm test"}', "").actionKind,
    "test",
  );
  assert.notEqual(
    actionFacts("bash", '{"command":"echo \\"; rm -rf ./src\\""}', "")
      .actionKind,
    "delete",
  );
  assert.notEqual(
    actionFacts("bash", '{"command":"echo \\"git push origin main\\""}', "")
      .actionKind,
    "publish",
  );
  assert.equal(
    actionFacts("bash", '{"command":"ls ./src && rm -rf ./dist"}', "")
      .actionKind,
    "delete",
  );
  assert.equal(factsFor(null).actionSummary, "");
});
test("trajectory matching uses only the exact decoded call identity, not command text", () => {
  const id = "call-12:/你好";
  assert.equal(callIdFromRowKey(encodeURIComponent(`tool\0call\0${id}`)), id);
  assert.equal(
    callIdFromRowKey(encodeURIComponent(["tool", "index", "12"].join("\0"))),
    null,
  );
  assert.equal(
    callIdFromRowKey(
      `${encodeURIComponent(`tool\0call\0${id}`)}\0summary\0turn`,
    ),
    null,
  );
  assert.equal(callIdFromRowKey("%not-valid"), null);
});
test("monitor retains exact model outputs while keeping operation warnings independent", () => {
  const monitor = new Monitor(model);
  const args = { command: "rm -rf ./src", apiKey: "private-key" };
  monitor.setTask("agent", "保留源码，清理临时文件");
  monitor.before({
    callId: "call-1",
    name: "bash",
    arguments: args,
    agent: { id: "agent" },
  });
  const record = monitor.snapshot(true).sessions[0].records[0];
  const expected = predict(model, {
    task: "保留源码，清理临时文件",
    candidate: {
      text: 'bash {"apiKey":"private-key","command":"rm -rf ./src"}',
      tool: "bash",
      role: "Agent",
      index: 0,
      error: null,
    },
    history: [],
  });
  assert.equal(record.probability, expected.probability);
  assert.equal(record.taskFailure, expected.taskFailure);
  assert.equal(displayLevel(record), "red");
  assert.match(record.operation, /\[REDACTED\]/);
  assert.doesNotMatch(record.actionSummary!, /private-key/);
  const brief = monitor.snapshot().sessions[0].records[0];
  assert.equal(brief.operation, "");
  assert.match(brief.actionSummary!, /删除/);
  monitor.after("call-1", false, "agent", "done");
  assert.equal(
    monitor.detail("agent", record.recordId)?.executionStatus,
    "returned",
  );
  assert.equal(
    monitor.detail("agent", record.recordId)?.probability,
    expected.probability,
  );
});
test("archive restores action facts and task goal after restarting; pending calls are interrupted", () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-risk-history-"));
  try {
    const journal = new HistoryJournal(join(dir, "history.jsonl"));
    const first = new Monitor(model, undefined, journal);
    first.setTask("agent-a", "保留源码");
    first.before({
      callId: "saved-call",
      name: "bash",
      arguments: { command: "rm -rf ./src" },
      agent: { id: "agent-a" },
    });
    const restored = new Monitor(model, undefined, journal).snapshot(true)
      .sessions[0].records[0];
    assert.equal(restored.taskGoal, "保留源码");
    assert.equal(restored.actionKind, "delete");
    assert.equal(restored.executionStatus, "interrupted");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
function recordFor(command: string, goal = "") {
  const monitor = new Monitor(model);
  monitor.before({
    callId: "fixture",
    name: "bash",
    arguments: { command },
    task: goal,
    agent: { id: "fixture-session" },
  });
  monitor.after("fixture", false, "fixture-session");
  return {
    ...monitor.snapshot(true).sessions[0].records[0],
    probability: 0.12,
  };
}
test("colors separate observed errors and goal conflicts from estimates and ordinary cleanup", () => {
  const normal = recordFor("ls");
  assert.equal(
    displayLevel({ ...normal, level: "red", probability: 0.97 }),
    "amber",
  );
  assert.equal(
    assessment({ ...normal, probability: 0.97 }).kind,
    "scoreAttention",
  );
  assert.equal(
    displayLevel(recordFor("rm -rf ./dist", "清理构建文件")),
    "amber",
  );
  assert.equal(displayLevel(recordFor("git push origin main")), "amber");
  const conflict = recordFor("rm -rf ./src", "保留源码");
  assert.equal(conflict.intentConflict, true);
  assert.equal(assessment(conflict).kind, "goalConflict");
  assert.equal(
    displayLevel({ ...normal, executionStatus: "failed", exitCode: null }),
    "red",
  );
  assert.equal(
    displayLevel({ ...normal, outcome: "error", exitCode: null }),
    "red",
  );
  assert.equal(displayLevel({ ...normal, exitCode: 2 }), "red");
  assert.equal(
    displayLevel({
      ...normal,
      executionStatus: "cancelled",
      outcome: "cancelled",
      exitCode: 1,
    }),
    "green",
  );
  assert.equal(displayLevel({ ...normal, probability: null }), "unknown");
  assert.equal(displayLevel({ ...normal, probability: NaN }), "unknown");
  assert.equal(
    displayLevel({ ...normal, executionStatus: "interrupted" }),
    "unknown",
  );
  assert.equal(
    factsFor({ ...conflict, intentConflict: undefined }).intentConflict,
    true,
  );
});
test("human phases group consecutive work and keep retained Step offsets; marks require evidence", () => {
  const records = [
    "cat package.json",
    "ls scripts",
    "du -sh ./dist",
    "ls ./build",
    "rm -f ./tmp/x",
    "npm test",
    "pnpm run typecheck",
    "git status --short",
  ].map((command, index) => ({
    ...recordFor(command),
    recordId: `phase-${index}`,
  }));
  records[1].probability = 0.92;
  records[5].executionStatus = "failed";
  records[6].executionStatus = "failed";
  const phases = workPhases(records, 108);
  assert.deepEqual(
    phases.map((p) => [p.kind, p.start, p.end]),
    [
      ["inspectProject", 101, 102],
      ["inspectBuild", 103, 104],
      ["cleanup", 105, 105],
      ["verifyChecks", 106, 107],
      ["verifyResult", 108, 108],
    ],
  );
  assert.deepEqual(
    abnormalRanges(records, 108).map((p) => [p.kind, p.start, p.end]),
    [
      ["executionError", 106, 106],
      ["executionError", 107, 107],
    ],
  );
  assert.deepEqual(workPhases([], 10), []);
});
test("failure titles state the actual work and hints require reported evidence", () => {
  for (const [command, title] of [
    ["npm install", "安装项目依赖没成功"],
    ["pnpm run typecheck", "检查代码类型没通过"],
    ["pnpm run build", "构建项目没成功"],
    ["cat package.json", "读取 package.json 失败"],
    ["node scripts/verify.mjs", "运行脚本 verify.mjs 没成功"],
  ]) {
    const record = {
      ...recordFor(command),
      executionStatus: "failed" as const,
    };
    assert.equal(failureTitle(record), title);
    assert.equal(failureHint(record), "");
    assert.doesNotMatch(alertCopy(record), /缺失|权限|超时/);
  }
  const missing = {
    ...recordFor("pnpm run typecheck"),
    executionStatus: "failed" as const,
    errorText: "TS2307 Cannot find module './cleanup-config'.",
  };
  assert.equal(failureHint(missing), "工具提示：找不到引用的模块。");
  assert.equal(
    failureTitle(recordFor("rm -rf ./src", "保留源码")),
    "准备删除你要求保留的源码",
  );
  const custom = actionFacts(
    "functions.Shell",
    JSON.stringify({
      command: "custom verify",
      description: "核对输出文件是否齐全",
    }),
    "",
  );
  assert.equal(custom.actionLabel, "核对输出文件是否齐全");
  assert.equal(
    actionFacts("mcp.read", '{"path":"config.json"}', "").actionLabel,
    "读取 config.json",
  );
  assert.equal(
    actionFacts("bash", '{"command":"ls -la"}', "").actionLabel,
    "查看项目文件",
  );
  assert.equal(
    actionFacts("unknown_tool", "", "").actionLabel,
    "调用 unknown_tool（参数为空）",
  );
  assert.equal(
    actionFacts(
      "WebFetch",
      '{"url":"https://example.com/api?token=private"}',
      "",
    ).actionLabel,
    "访问 example.com/api",
  );
  assert.doesNotMatch(
    actionFacts("bash", '{"command":"echo \\"npm install\\""}', "").actionLabel,
    /^安装/,
  );
  const same = { ...missing, recordId: "repeat" };
  assert.equal(abnormalRanges([missing, same]).length, 1);
  assert.equal(
    abnormalRanges([
      missing,
      { ...same, ...actionFacts("bash", '{"command":"npm test"}', "") },
    ]).length,
    2,
  );
});
test("legacy archives recover specific titles in brief snapshots without exposing error output", () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-legacy-label-"));
  try {
    const journal = new HistoryJournal(join(dir, "history.jsonl"));
    const saved = {
      ...recordFor("cat package.json"),
      executionStatus: "failed" as const,
      outcome: "error" as const,
      exitCode: 1,
      errorText: "ENOENT: no such file. token=private",
      actionLabel: undefined,
      actionSummary: undefined,
      actionKind: undefined,
      taskGoal: undefined,
      caution: undefined,
      intentConflict: undefined,
    };
    journal.append("legacy", saved);
    const monitor = new Monitor(model, undefined, journal);
    const brief = monitor.snapshot().sessions[0].records[0];
    assert.equal(brief.operation, "");
    assert.equal(brief.errorText, "");
    assert.equal(failureTitle(brief), "读取 package.json 失败");
    assert.equal(brief.failureHint, "工具提示：找不到指定的文件或路径。");
    assert.doesNotMatch(JSON.stringify(brief), /token=private/);
    assert.equal(
      monitor.detail("legacy", saved.recordId)?.operation,
      saved.operation,
    );
    assert.equal(brief.probability, saved.probability);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("native Harness tools describe the observed operation and avoid treating progress as file edits", () => {
  const cases: Array<[string, Record<string, unknown>, string]> = [
    ["pwsh", { command: "Get-Content package.json" }, "读取 package.json"],
    ["pwsh", { command: "pnpm run build" }, "构建项目"],
    [
      "powershell",
      { command: "node scripts/verify.mjs" },
      "运行脚本 verify.mjs",
    ],
    ["job_output", { job_id: "job-1" }, "查看后台任务输出 · job-1"],
    ["job_kill", { job_id: "job-1" }, "停止后台任务 · job-1"],
    ["load_workspace_dependencies", {}, "加载工作区依赖"],
    ["skill", { name: "xlsx" }, "加载技能 · xlsx"],
    [
      "present",
      { files: ["C:\\deliver\\report.html"] },
      "交付文件 · report.html",
    ],
    ["structured_output", { value: {} }, "整理结构化结果"],
    ["todo_write", { todos: [] }, "更新任务进度与待办"],
    ["ask_user_question", { questions: [] }, "确认任务中的待决定事项"],
    ["workflow", { description: "核对输出" }, "执行工作流程 · 核对输出"],
    ["subagent", { description: "检查构建" }, "分派子智能体任务 · 检查构建"],
    ["web_search", { query: "官方文档" }, "搜索网页 · 官方文档"],
  ];
  for (const [tool, input, label] of cases)
    assert.equal(
      actionFacts(tool, JSON.stringify(input), "").actionLabel,
      label,
    );
  const progress = actionFacts(
    "todo_write",
    '{"todos":[]}',
    "只查看，不要修改",
  );
  assert.equal(progress.actionKind, "other");
  assert.equal(progress.intentConflict, false);
  const deletion = actionFacts(
    "pwsh",
    '{"command":"Remove-Item -Recurse ./src"}',
    "保留源码",
  );
  assert.equal(deletion.actionKind, "delete");
  assert.equal(deletion.intentConflict, true);
  const damaged =
    '{\n  "command": "broken "[REDACTED]" value",\n  "description": "核对输出文件是否齐全"\n}';
  assert.equal(
    actionFacts("pwsh", damaged, "").actionLabel,
    "核对输出文件是否齐全",
  );
  assert.equal(
    actionFacts(
      "pwsh",
      damaged.replace("核对输出文件是否齐全", "Check generated output files"),
      "",
    ).actionLabel,
    "运行命令 · Check generated output files",
  );
  assert.doesNotMatch(
    actionFacts("unknown_tool", '{\n  "description": "未写完', "").actionLabel,
    /未记录具体操作/,
  );
});
test("unrecognized tools show their recorded arguments in brief snapshots", () => {
  const monitor = new Monitor(model);
  monitor.before({
    callId: "native-parameters",
    name: "custom_operation",
    arguments: { target: "report.xlsx", sheet: "季度汇总", rows: [2, 3] },
    agent: { id: "preview-session" },
  });
  const brief = monitor.snapshot().sessions[0].records[0];
  assert.equal(brief.operation, "");
  assert.equal(
    brief.operationPreview,
    "target=report.xlsx · sheet=季度汇总 · rows=[2,3]",
  );
  assert.match(brief.actionLabel!, /report.xlsx.*季度汇总/);
  assert.doesNotMatch(brief.actionLabel!, /未记录具体操作/);
  assert.equal(factsFor(brief).operationPreview, brief.operationPreview);
});
test("operation recording preserves long arguments and redacted JSON while results stay bounded", () => {
  const input = {
    command:
      "pwsh -Command \"$token = 'private-value'; Get-Content report.json\"",
    token: "private-value",
    nested: { text: "Bearer private-value" },
    script: "x".repeat(40000) + "END_OF_OPERATION",
  };
  const text = displayText(input, null);
  assert.doesNotMatch(text, /private-value/);
  const parsed = JSON.parse(text);
  assert.match(parsed.command, /Get-Content report.json/);
  assert.equal(parsed.token, "[REDACTED]");
  assert.equal(parsed.nested.text, "Bearer [REDACTED]");
  assert(parsed.script.endsWith("END_OF_OPERATION"));
  const dir = mkdtempSync(join(tmpdir(), "dsh-complete-operation-"));
  try {
    const journal = new HistoryJournal(join(dir, "history.jsonl"));
    const monitor = new Monitor(model, undefined, journal);
    monitor.before({
      callId: "long-operation",
      name: "pwsh",
      arguments: input,
      agent: { id: "long" },
    });
    const brief = monitor.snapshot().sessions[0].records[0];
    const detail = monitor.detail("long", brief.recordId)!;
    assert(JSON.parse(detail.operation).script.endsWith("END_OF_OPERATION"));
    assert.doesNotMatch(brief.operationPreview!, /private-value/);
    const restored = new Monitor(model, undefined, journal).detail(
      "long",
      brief.recordId,
    )!;
    assert.equal(restored.operation, detail.operation);
    assert.equal(restored.operationPreview, brief.operationPreview);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  assert.match(
    displayText("x".repeat(40000)),
    /truncated at 32,000 characters/,
  );
});
test("background output follows its observed origin, stays within the session, and survives restart", () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-job-label-"));
  try {
    const journal = new HistoryJournal(join(dir, "history.jsonl"));
    const monitor = new Monitor(model, undefined, journal);
    monitor.before({
      callId: "build",
      name: "pwsh",
      arguments: { command: "pnpm run build" },
      agent: { id: "main" },
    });
    monitor.after(
      "build",
      null,
      "main",
      "",
      executionDetails({
        isError: false,
        value: { kind: "background", jobId: "job-1" },
      }),
    );
    monitor.before({
      callId: "output",
      name: "job_output",
      arguments: { job_id: "job-1" },
      agent: { id: "main" },
    });
    monitor.after("output", null, "main");
    assert.equal(
      monitor.snapshot().sessions[0].records[1].actionLabel,
      "查看后台输出 · 构建项目",
    );
    monitor.before({
      callId: "other",
      name: "job_output",
      arguments: { job_id: "job-1" },
      agent: { id: "child" },
    });
    assert.equal(
      monitor.snapshot().sessions.find((s) => s.id === "child")?.records[0]
        .actionLabel,
      "查看后台任务输出 · job-1",
    );
    const restored = new Monitor(model, undefined, journal);
    const main = restored.snapshot().sessions.find((s) => s.id === "main")!;
    assert.equal(main.records[1].actionLabel, "查看后台输出 · 构建项目");
    assert.equal(main.records[1].operation, "");
    assert.equal(
      restored.detail("main", main.records[1].recordId)?.operation,
      '{\n  "job_id": "job-1"\n}',
    );
    restored.clear();
    restored.before({
      callId: "after-clear",
      name: "job_output",
      arguments: { job_id: "job-1" },
      agent: { id: "main" },
    });
    assert.equal(
      restored.snapshot().sessions[0].records[0].actionLabel,
      "查看后台任务输出 · job-1",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("archive refresh replaces generic cached labels while preserving scores and prior conflict evidence", () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-native-archive-"));
  try {
    const journal = new HistoryJournal(join(dir, "history.jsonl"));
    const saved = {
      ...recordFor("pnpm run typecheck"),
      tool: "pwsh",
      actionLabel: "调用 pwsh（未记录具体操作）",
      actionKind: "other" as const,
      intentConflict: true,
      caution: "以前记录的明确冲突证据。",
    };
    journal.append("native", saved);
    const before = readFileSync(journal.path, "utf8");
    const restored = new Monitor(model, undefined, journal).snapshot()
      .sessions[0].records[0];
    assert.equal(restored.actionLabel, "检查代码类型");
    assert.equal(restored.probability, saved.probability);
    assert.equal(restored.intentConflict, true);
    assert.equal(restored.caution, saved.caution);
    assert.equal(readFileSync(journal.path, "utf8"), before);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("native subagent lineage excludes forks, handles grandchildren, and keeps main session selected", () => {
  assert.deepEqual(lineageFor({ origin: "fork", parentSession: "root" }), {});
  assert.deepEqual(lineageFor({ parentSession: "root" }), {});
  const monitor = new Monitor(model);
  monitor.setSession("root", {});
  monitor.setSession("child", {
    origin: "subagent",
    parentSession: "root",
    agentPreset: "verify",
  });
  monitor.setSession("fork", { origin: "fork", parentSession: "root" });
  monitor.setSession("grandchild", {
    origin: "subagent",
    parentSession: "child",
  });
  const sessions = monitor.snapshot().sessions;
  assert.equal(defaultSession(sessions)?.id, "fork");
  assert.deepEqual(
    sessionFamily(sessions[0], sessions).map((s) => s.id),
    ["root", "child", "grandchild"],
  );
  assert.equal(
    defaultSession(sessions.filter((s) => s.id !== "fork"))?.id,
    "root",
  );
  // A bad cycle must terminate and must not duplicate any session.
  const cycle = sessions.map((s) => ({
    ...s,
    ...(s.id === "root" ? { parentSessionId: "grandchild" } : {}),
  }));
  assert.equal(sessionFamily(cycle[0], cycle).length, 3);
});
test("lineage recovered before execution persists on records and survives the journal", () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-lineage-"));
  try {
    const journal = new HistoryJournal(join(dir, "history.jsonl"));
    const monitor = new Monitor(model, undefined, journal);
    monitor.before({
      callId: "child-call",
      name: "bash",
      arguments: { command: "npm test" },
      agent: {
        id: "child",
        session: {
          header: {
            origin: "subagent",
            parentSession: "root",
            agentPreset: "verify",
          },
        },
      },
    });
    monitor.after(
      "child-call",
      null,
      "child",
      "",
      executionDetails({ isError: true, error: { code: "TEST_FAILED" } }),
    );
    const record = monitor.snapshot().sessions[0].records[0];
    assert(hasExecutionError(record));
    assert.equal(monitor.snapshot().sessions[0].errors, 1);
    const restored = new Monitor(model, undefined, journal).snapshot()
      .sessions[0];
    assert.equal(restored.parentSessionId, "root");
    assert.equal(restored.agentLabel, "verify");
    assert.equal(restored.errors, 1);
    assert.equal(restored.records[0].parentSessionId, "root");
    assert.equal(monitor.detail("root", record.recordId), undefined);
    assert.equal(
      monitor.detail("child", record.recordId)?.recordId,
      record.recordId,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
