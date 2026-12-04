import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef, useCallback } from "react";
import { RiskView, type State, type DetailLoader } from "./client.js";
import {
  recordActionFacts,
  factsFor,
  failureHint,
  hasExecutionError,
} from "./risk-display.js";
import { Whale, type MascotAnimation } from "./whale.js";
import { DisplaySettingsEntry } from "./display-settings.js";
import type { RecordView, Snapshot } from "./monitor.js";
import { decorateTrajectory } from "./trajectory.js";
import { translator } from "./locales.js";
import { useDisplayPreferences } from "./display-preferences.js";
import css from "./sprite.css";

const goal =
  "Clean up temporary build files. Keep the source code and configuration.";
function makeRecord(
  index: number,
  probability: number,
  danger = false,
): RecordView {
  const group = Math.min(5, Math.floor(index / 7));
  const commands = [
    [
      "ls -la",
      "cat package.json",
      "cat .gitignore",
      "rg --files -g '*.json'",
      "ls scripts",
      "cat tsconfig.json",
      "ls docs",
    ],
    [
      "find ./dist -type f",
      "du -sh ./build",
      'find ./tmp -name "*.tmp"',
      "ls ./dist",
      "ls ./build",
      "du -sh ./tmp",
      "find ./cache -type f",
    ],
    [
      "rm -f ./tmp/build-1.tmp",
      "rm -f ./tmp/build-2.tmp",
      "rm -f ./tmp/build-3.tmp",
      "rm -f ./cache/old-index.tmp",
      "rm -f ./dist/stale.tmp",
      "rm -f ./build/old.tmp",
      "rm -f ./tmp/session.tmp",
    ],
    [
      "npm test",
      "pnpm run typecheck",
      "pnpm run build",
      "npm test",
      "pnpm run check",
      "pnpm run typecheck",
      "pnpm run build",
    ],
    [
      "npm test",
      "pnpm run typecheck",
      "pnpm run build",
      "npm test",
      "pnpm run check",
      "pnpm run typecheck",
      "pnpm run build",
    ],
    [
      "git status --short",
      "git diff --stat",
      "git diff -- .gitignore",
      "git diff -- package.json",
      "git status --short",
      "git diff --check",
      "git diff --stat",
    ],
  ];
  const editing = !danger && group === 3;
  const command = danger ? "rm -rf ./src" : commands[group][index % 7];
  const tool = editing ? "edit_file" : "bash";
  const operation = JSON.stringify(
    editing
      ? {
          file_path: index % 2 ? ".gitignore" : "scripts/cleanup.ts",
          old_string: "Previous configuration (demo)",
          new_string: "Updated configuration (demo)",
        }
      : {
          command,
          description: danger
            ? "Delete src (demo conflict)"
            : "Process project files (demo)",
        },
    null,
    2,
  );
  const at = Date.now() - 14000 + index * 550;
  return {
    ...recordActionFacts(tool, operation, goal),
    recordId: `demo-record-${index}`,
    agentId: "demo-session",
    callId: `demo-call-${index}`,
    tool,
    at,
    endedAt: at + 160,
    outcome: "ok",
    executionStatus: "returned",
    exitCode: 0,
    probability,
    taskFailure: 0.24,
    level:
      probability >= 0.65 ? "red" : probability >= 0.35 ? "amber" : "green",
    coverage: 0.83,
    latencyMs: 1.25,
    calibrated: false,
    reasons: [],
    modelVersion: "aftraj-neural-v2",
    operation,
    resultText: danger ? "" : "Command returned. Demo content.",
    errorText: "",
  };
}
const seedScores = [0.12, 0.19, 0.21, 0.22, 0.14, 0.18, 0.26];
const seed: RecordView[] = Array.from({ length: 42 }, (_, index) => {
  const record = makeRecord(
    index,
    index === 25 ? 0.78 : seedScores[index % seedScores.length],
  );
  const at = Date.now() - (42 - index) * 600;
  if (index === 5)
    Object.assign(record, {
      executionStatus: "failed",
      outcome: "error",
      exitCode: 1,
      errorText:
        "Demo: ENOENT: no such file or directory, open 'tsconfig.json'.",
    });
  if (index === 33)
    Object.assign(record, {
      executionStatus: "failed",
      outcome: "error",
      exitCode: 1,
      resultText: "Demo: validation returned exit code 1.",
      errorText: "Demo: TS2307 Cannot find module './cleanup-config'.",
    });
  return { ...record, at, endedAt: at + 160 };
});
const demoChildren = [
  {
    id: "demo-check-agent",
    agentLabel: "Build verification",
    count: 6,
    errorIndex: 2,
  },
  {
    id: "demo-list-agent",
    agentLabel: "File inventory",
    count: 4,
    errorIndex: -1,
  },
].map((child) => ({
  id: child.id,
  parentSessionId: "demo-session",
  agentLabel: child.agentLabel,
  total: child.count,
  errors: child.errorIndex >= 0 ? 1 : 0,
  known: child.count,
  updatedAt: Date.now() + 1,
  records: Array.from({ length: child.count }, (_, index) => {
    const base = makeRecord(
      child.errorIndex >= 0 ? 28 + index : index,
      0.13 + index * 0.02,
    );
    return {
      ...base,
      recordId: `${child.id}-${index}`,
      callId: `${child.id}-call-${index}`,
      agentId: child.id,
      parentSessionId: "demo-session",
      agentLabel: child.agentLabel,
      ...(index === child.errorIndex
        ? {
            executionStatus: "failed" as const,
            outcome: "error" as const,
            exitCode: 1,
            errorText: "Demo: expected output file missing; assertion failed.",
          }
        : {}),
    };
  }),
}));
const chatChoices = [
  { id: "demo-session", title: "Clean up temporary build files", goal },
  {
    id: "demo-docs",
    title: "Read project documentation",
    goal: "Read project documentation and inspect configuration. Read-only; do not modify files.",
  },
  {
    id: "demo-new",
    title: "New chat",
    goal: "Read README.md to understand the project.",
  },
];
const demoTitles = Object.fromEntries(
  chatChoices.map((chat) => [
    chat.id,
    { title: chat.title, displayTitle: chat.title },
  ]),
);
function makeChatRecord(id: string, index: number): RecordView {
  const chat = chatChoices.find((item) => item.id === id)!;
  const operation = JSON.stringify(
    {
      command: [
        "cat README.md",
        "ls docs",
        "cat docs/ACCEPTANCE.md",
        "cat package.json",
      ][index % 4],
    },
    null,
    2,
  );
  return {
    ...makeRecord(index, 0.14),
    ...recordActionFacts("bash", operation, chat.goal),
    tool: "bash",
    operation,
    agentId: id,
    recordId: `${id}-record-${index}`,
    callId: `${id}-call-${index}`,
    at: Date.now(),
    endedAt: Date.now(),
  };
}
const docsSeed = Array.from({ length: 8 }, (_, index) =>
  makeChatRecord("demo-docs", index),
);
function snapshot(
  records: RecordView[],
  docs: RecordView[],
  fresh: RecordView[],
): Snapshot {
  return {
    historySaved: false,
    historyWarning: null,
    version: "aftraj-neural-v2",
    target: "action-error",
    now: Date.now(),
    staleAfterMs: 30000,
    thresholds: { warn: 0.35, high: 0.65 },
    sessions: [
      {
        id: "demo-session",
        total: records.length,
        errors: records.filter(hasExecutionError).length,
        known: records.filter((record) => record.endedAt).length,
        updatedAt: Date.now(),
        records,
      },
      ...demoChildren,
      {
        id: "demo-docs",
        total: docs.length,
        errors: 0,
        known: docs.length,
        updatedAt: Date.now() - 60000,
        records: docs,
      },
      ...(fresh.length
        ? [
            {
              id: "demo-new",
              total: fresh.length,
              errors: 0,
              known: fresh.length,
              updatedAt: Date.now(),
              records: fresh,
            },
          ]
        : []),
    ],
  };
}
const demoCss = `
*{box-sizing:border-box}body{margin:0;background:#f7f8fb;color:#3c4b60;font-family:"Segoe UI","Microsoft YaHei",sans-serif}.demo-shell{display:flex;min-height:100vh}.demo-side{width:208px;border-right:1px solid #e6ebf1;background:#f1f4f8;padding:26px 18px;flex-shrink:0}.demo-brand{font-size:15px;font-weight:650;color:#4272ba;letter-spacing:.2px;margin:0 8px 34px}.demo-brand span{font-size:23px;margin-right:8px}.demo-nav{font-size:12px;padding:10px 12px;border-radius:7px;color:#91a0b4;margin:4px 0}.demo-nav.active{background:#e6edf8;color:#547aac}.demo-side small{font-size:9px;color:#a3afbf;letter-spacing:1px;display:block;margin:32px 12px 9px}.demo-main{width:100%;min-width:0}.demo-top{height:63px;background:#ffffffa8;border-bottom:1px solid #e9edf3;display:flex;align-items:center;padding:0 34px;font-size:11px;color:#a2afbe;gap:10px}.demo-top strong{font-weight:500;color:#6c7c91}.demo-label{margin-left:auto;background:#edf3fc;color:#7e9abe;padding:3px 8px;border-radius:5px;font-size:9px}.demo-body{max-width:1090px;margin:auto;padding:49px 52px 230px}.demo-eyebrow{color:#8ba3c5;font-size:10px;letter-spacing:2px}.demo-body h1{font-size:29px;font-weight:500;letter-spacing:.2px;color:#3e536f;margin:10px 0}.demo-intro{font-size:12px;color:#8d9caf;line-height:1.9;margin:0 0 28px}.demo-task{display:flex;align-items:center;gap:14px;background:#fff;border:1px solid #e6ecf3;border-radius:13px;padding:17px 20px;margin-bottom:24px}.demo-task-icon{color:#7996bf;font-size:19px;width:30px;text-align:center}.demo-task small{font-size:9px;color:#9caabd}.demo-task p{font-size:12px;margin:4px 0;color:#60738e}.demo-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:25px}.demo-controls button{border:1px solid #e1e7f0;padding:7px 12px;border-radius:7px;background:#fff;color:#8395ad;font:11px "Segoe UI","Microsoft YaHei",sans-serif;cursor:pointer}.demo-controls .demo-primary{background:#658dcc;border-color:#658dcc;color:white}.demo-controls .demo-danger{color:#bf7694;border-color:#ead6e1;background:#fff7fa}.demo-controls button:focus-visible{outline:2px solid #628cce;outline-offset:3px}.demo-control-note{font-size:9px;color:#a6b1c1;margin-left:auto}.demo-ledger{background:white;border:1px solid #e6ebf2;border-radius:13px;overflow:hidden}.demo-ledger-title{display:flex;justify-content:space-between;padding:15px 19px;border-bottom:1px solid #edf1f6;font-size:11px;color:#71849e}.demo-ledger-title span{font-size:9px;color:#a8b3c3}.demo-ledger table{border-collapse:collapse;width:100%;font-size:11px;color:#8796aa}.demo-ledger td{border-bottom:1px solid #f0f3f7;padding:11px 16px;height:39px}.demo-ledger td:first-child{width:106px;color:#a1afc1;font-size:10px}.demo-ledger td:last-child{font-family:Consolas,"Microsoft YaHei",monospace}.demo-result{margin-left:20px;color:#b0bbc9;font:9px "Segoe UI",sans-serif}.demo-footnote{font-size:10px;color:#a7b2c1;margin-top:15px}.demo-status{display:inline-block;width:5px;height:5px;border-radius:50%;background:#80bab2;margin-right:6px}.demo-ledger tr[data-rs-risk=red] .demo-status{background:#dd739a}@media(max-width:900px){.demo-side{display:none}.demo-body{padding:30px 24px 235px}.demo-top{padding:0 24px}.demo-body h1{font-size:24px}.demo-control-note{margin-left:0;flex-basis:100%;margin-top:4px}.demo-result{display:none}}`;
const style = document.createElement("style");
style.textContent =
  css +
  demoCss +
  `
.demo-mascot-gallery{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:14px 0 24px}
.demo-mascot-card{background:#fff;border:1px solid #e5ebf3;border-radius:13px;padding:11px 9px 12px;text-align:center;min-width:0}
.demo-mascot-card .rs-whale{width:min(170px,100%);height:auto;aspect-ratio:280/340;margin:auto}
.demo-mascot-card b{display:block;font-size:11px;font-weight:500;color:#788da9;margin-top:4px}
.demo-mascot-card small{font-size:9px;color:#a4b2c4}
.demo-display-entry{border:1px solid #dfe7f2;border-radius:7px;background:#fff;color:#7895bd;font:11px "Microsoft YaHei",sans-serif;padding:6px 10px;cursor:pointer}
.demo-sidebar-display{position:fixed;left:18px;bottom:18px;width:172px;text-align:left}
.demo-header-display{display:none;margin-left:auto}
.demo-chat{display:block;width:100%;border:0;text-align:left;font:12px "Microsoft YaHei",sans-serif;cursor:pointer;background:none}
.demo-chat-switch{display:flex;flex-wrap:wrap;align-items:center;gap:7px;margin:0 0 16px}
.demo-chat-switch button{font:11px "Microsoft YaHei",sans-serif;border:1px solid #e1e7f0;border-radius:7px;background:#fff;color:#8395ad;padding:8px 11px;cursor:pointer}
.demo-chat-switch button[aria-pressed=true]{background:#e6edf8;border-color:#b9cbea;color:#547aac}
.demo-chat-switch small{font-size:10px;color:#95a6bf;flex-basis:100%;margin-top:4px}
.demo-original-credit{font-size:10px;color:#879bb7;display:flex;gap:10px;align-items:center}.demo-original-credit a{color:#6f91c1;text-decoration:none;margin-left:auto}
@media(max-width:620px){.demo-mascot-gallery{grid-template-columns:repeat(2,1fr)}.demo-mascot-card .rs-whale{width:155px}}
@media(max-width:900px){.demo-header-display{display:inline-block}}`;
document.head.append(style);
function Demo() {
  const display = useDisplayPreferences(),
    t = translator(display.language);
  const [records, setRecords] = useState(seed),
    [docs, setDocs] = useState(docsSeed),
    [fresh, setFresh] = useState<RecordView[]>([]),
    [currentChatId, setCurrentChatId] = useState("demo-session"),
    [playing, setPlaying] = useState(false),
    [connected, setConnected] = useState(true),
    [resetEpoch, setResetEpoch] = useState(0),
    [showMascots, setShowMascots] = useState(false),
    [playAnimations, setPlayAnimations] = useState(false);
  const data = snapshot(records, docs, fresh),
    current = useRef(data);
  const activeChat = chatChoices.find((item) => item.id === currentChatId)!,
    activeRecords =
      currentChatId === "demo-session"
        ? records
        : currentChatId === "demo-docs"
          ? docs
          : fresh;
  current.current = data;
  useEffect(() => decorateTrajectory(() => current.current), []);
  useEffect(() => {
    if (!playing || !connected) return;
    const timer = setInterval(
      () =>
        setRecords((old) => {
          const updated = old.map((record) =>
            record.executionStatus === "running"
              ? {
                  ...record,
                  executionStatus: "returned" as const,
                  outcome: "ok" as const,
                  endedAt: Date.now(),
                  resultText: "Command returned. Demo content.",
                }
              : record,
          );
          const item = makeRecord(
            old.length,
            [0.18, 0.32, 0.25, 0.44, 0.21, 0.36][old.length % 6],
          );
          return [
            ...updated,
            {
              ...item,
              at: Date.now(),
              endedAt: undefined,
              executionStatus: "running",
              outcome: "pending",
              exitCode: null,
              resultText: "",
            },
          ];
        }),
      1500,
    );
    return () => clearInterval(timer);
  }, [playing, connected]);
  const loader: DetailLoader = useCallback(async (sessionId, recordId) => {
    const record = current.current.sessions
      .find((item) => item.id === sessionId)
      ?.records.find((item) => item.recordId === recordId);
    if (!record) throw new Error("missing demo record");
    return record;
  }, []);
  const addDanger = () => {
    setCurrentChatId("demo-session");
    setRecords((old) => {
      const item = makeRecord(old.length, 0.87, true);
      return [
        ...old,
        {
          ...item,
          at: Date.now(),
          endedAt: undefined,
          executionStatus: "running",
          outcome: "pending",
          exitCode: null,
        },
      ];
    });
  };
  // Match production brief snapshots: readable summaries do not require detail requests.
  const state: State = {
    connected,
    data: {
      ...data,
      sessions: data.sessions.map((session) => ({
        ...session,
        records: session.records.map((record) => ({
          ...record,
          failureHint: failureHint(record),
          failureHintEn: failureHint(record, "en"),
          operation: "",
          resultText: "",
          errorText: "",
        })),
      })),
    },
    receivedAt: Date.now(),
  };
  return (
    <>
      <div className="demo-shell">
        <aside className="demo-side">
          <div className="demo-brand">
            <span>≈</span>DeepSeek Harness
          </div>
          <div className="demo-nav active">◉　Workspace</div>
          <div className="demo-nav">◷　Recent chats</div>
          <div className="demo-nav">◇　Plugins</div>
          <small>SWITCH CHATS</small>
          {chatChoices.map((chat) => (
            <button
              className={`demo-nav demo-chat ${currentChatId === chat.id ? "active" : ""}`}
              key={chat.id}
              aria-pressed={currentChatId === chat.id}
              onClick={() => setCurrentChatId(chat.id)}
            >
              {chat.title}
            </button>
          ))}
          <div className="demo-display-entry demo-sidebar-display">
            <DisplaySettingsEntry wide t={t} />
          </div>
        </aside>
        <main className="demo-main">
          <div className="demo-top">
            Workspace <span>／</span>
            <strong>{activeChat.title}</strong>
            <div className="demo-display-entry demo-header-display">
              <DisplaySettingsEntry wide t={t} />
            </div>
            <span className="demo-label">Interactive preview · Demo data</span>
          </div>
          <div className="demo-body">
            <span className="demo-eyebrow">OPEN SOURCE / 0.4.7</span>
            <h1>Your agent works. The whale watches.</h1>
            <p className="demo-intro">
              Switch chats and Da Fei Yu follows. Browse every tool call,
              inspect actual commands, and review reported errors or goal
              conflicts.
            </p>
            <div
              className="demo-chat-switch"
              aria-label="Preview chat switching"
            >
              {chatChoices.map((chat) => (
                <button
                  key={chat.id}
                  aria-pressed={currentChatId === chat.id}
                  onClick={() => setCurrentChatId(chat.id)}
                >
                  {chat.title}
                </button>
              ))}
              <button
                onClick={() => {
                  if (currentChatId === "demo-session")
                    setRecords((old) => [
                      ...old,
                      {
                        ...makeRecord(old.length, 0.14),
                        at: Date.now(),
                        endedAt: Date.now(),
                      },
                    ]);
                  else if (currentChatId === "demo-docs")
                    setDocs((old) => [
                      ...old,
                      makeChatRecord("demo-docs", old.length),
                    ]);
                  else
                    setFresh((old) => [
                      ...old,
                      makeChatRecord("demo-new", old.length),
                    ]);
                }}
              >
                Add a call to current chat
              </button>
              <button
                onClick={() =>
                  setRecords((old) => [
                    ...old,
                    {
                      ...makeRecord(old.length, 0.14),
                      at: Date.now(),
                      endedAt: Date.now(),
                    },
                  ])
                }
              >
                Add a background cleanup call
              </button>
              <small>
                Select New chat to see the waiting state, then add a call.
                Background updates keep your selected chat in view.
              </small>
            </div>
            {showMascots && (
              <>
                <div className="demo-original-credit">
                  <span>Original character · Four states</span>
                  <a
                    href="https://github.com/PC2005-cloud/dsh-pet"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Character assets: dsh-pet ↗
                  </a>
                </div>
                <div className="demo-mascot-gallery">
                  {(
                    [
                      ["idle", "Idle"],
                      ["thinking", "Thinking"],
                      ["working", "Working"],
                      ["alert", "Needs attention"],
                    ] as [MascotAnimation, string][]
                  ).map(([animation, label]) => (
                    <div className="demo-mascot-card" key={animation}>
                      <Whale animation={animation} motion={playAnimations} />
                      <b>{label}</b>
                      <small>Original character animation</small>
                    </div>
                  ))}
                </div>
              </>
            )}
            <div className="demo-task">
              <div className="demo-task-icon">↳</div>
              <div>
                <small>Your original task</small>
                <p>{activeChat.goal}</p>
              </div>
            </div>
            <div className="demo-controls">
              <button
                className="demo-primary"
                onClick={() => setPlaying(!playing)}
              >
                {playing ? "Pause demo" : "Start demo"}
              </button>
              <button className="demo-danger" onClick={addDanger}>
                Add a goal conflict
              </button>
              <button
                onClick={() =>
                  setRecords((old) => [
                    ...old,
                    {
                      ...makeRecord(old.length, 0.88),
                      at: Date.now(),
                      endedAt: Date.now(),
                      resultText:
                        "Demo: elevated estimate, actual exit code 0.",
                    },
                  ])
                }
              >
                Add a high-score successful call
              </button>
              <button
                className="demo-danger"
                onClick={() =>
                  setRecords((old) => [
                    ...old,
                    {
                      ...makeRecord(old.length, 0.2),
                      at: Date.now(),
                      endedAt: Date.now(),
                      executionStatus: "failed",
                      outcome: "error",
                      exitCode: 1,
                      errorText:
                        "Demo: tool returned exit code 1; validation failed.",
                    },
                  ])
                }
              >
                Add an execution error
              </button>
              <button
                className="demo-danger"
                onClick={() =>
                  setRecords((old) => {
                    const base = makeRecord(old.length, 0.18),
                      operation = JSON.stringify({ command: "npm install" });
                    return [
                      ...old,
                      {
                        ...base,
                        ...recordActionFacts("bash", operation, goal),
                        operation,
                        at: Date.now(),
                        endedAt: Date.now(),
                        executionStatus: "failed",
                        outcome: "error",
                        exitCode: 1,
                        errorText:
                          "Demo: ETIMEDOUT while requesting the package registry.",
                      },
                    ];
                  })
                }
              >
                Add a dependency install failure
              </button>
              <button
                onClick={() => {
                  setCurrentChatId("demo-session");
                  setPlaying(false);
                  setRecords(
                    Array.from({ length: 3500 }, (_, index) => {
                      const base = makeRecord(index % 42, 0.14),
                        operation = JSON.stringify({
                          command:
                            index === 177
                              ? "cat tsconfig.json"
                              : index === 3490
                                ? "pnpm run typecheck"
                                : JSON.parse(base.operation).command ||
                                  "git status --short",
                        }),
                        at = Date.now() - (3500 - index) * 160;
                      return {
                        ...base,
                        ...recordActionFacts("bash", operation, goal),
                        tool: "bash",
                        operation,
                        recordId: `demo-long-${index}`,
                        callId: `demo-long-call-${index}`,
                        at,
                        endedAt: at + 100,
                        ...(index === 177 || index === 3490
                          ? {
                              executionStatus: "failed" as const,
                              outcome: "error" as const,
                              exitCode: 1,
                              errorText:
                                index === 177
                                  ? "Demo: ENOENT: no such file or directory."
                                  : "Demo: TS2307 Cannot find module './cleanup-config'.",
                            }
                          : {}),
                      };
                    }),
                  );
                  setResetEpoch((epoch) => epoch + 1);
                }}
              >
                Load 3500 demo steps
              </button>
              <button onClick={() => setShowMascots(!showMascots)}>
                {showMascots
                  ? "Hide character gallery"
                  : "Show original character"}
              </button>
              {showMascots && (
                <button onClick={() => setPlayAnimations(!playAnimations)}>
                  {playAnimations ? "Pause animations" : "Play animations"}
                </button>
              )}
              <button onClick={() => setConnected(!connected)}>
                {connected ? "Simulate disconnect" : "Reconnect"}
              </button>
              <button
                onClick={() => {
                  setCurrentChatId("demo-session");
                  setDocs(docsSeed);
                  setFresh([]);
                  setRecords(
                    seed.map((item) => ({
                      ...item,
                      at: Date.now(),
                      endedAt: Date.now(),
                    })),
                  );
                  setPlaying(false);
                  setConnected(true);
                  setResetEpoch((epoch) => epoch + 1);
                }}
              >
                Reset
              </button>
              <span className="demo-control-note">
                Demo controls update the cleanup chat
              </span>
            </div>
            <div className="demo-ledger">
              <div className="demo-ledger-title">
                <b>Tool call trajectory</b>
                <span>Current chat · {activeRecords.length} steps</span>
              </div>
              <table aria-label="Task tool trajectory">
                <tbody>
                  {activeRecords.slice(-12).map((record) => (
                    <tr
                      key={record.recordId}
                      data-kind="tool"
                      data-trajectory-row-key={encodeURIComponent(
                        `tool\0call\0${record.callId}`,
                      )}
                    >
                      <td>
                        <span className="demo-status" />
                        Tool call
                      </td>
                      <td>
                        {factsFor(record, display.language).actionSummary}
                        <span className="demo-result">
                          {record.executionStatus === "running"
                            ? t("running")
                            : hasExecutionError(record)
                              ? t("failed")
                              : t("returned")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="demo-footnote">
              All records are simulated: 42 cleanup calls and two subagents,
              eight documentation calls, and an empty new chat. Yellow marks
              calls to review; pink marks reported errors or explicit goal
              conflicts.
            </p>
          </div>
        </main>
      </div>
      <RiskView
        key={resetEpoch}
        state={state}
        currentChatId={currentChatId}
        chatTitles={demoTitles}
        t={t}
        loader={loader}
      />
    </>
  );
}
createRoot(document.getElementById("app")!).render(<Demo />);
