import {
  canonical,
  predict,
  type Prediction,
  type NeuralModel,
  type EventInput,
} from "./neural.js";
import { randomUUID } from "node:crypto";
import { displayText, type HistoryJournal } from "./history.js";
import {
  recordActionFacts,
  failureHint,
  hasExecutionError,
  type ActionKind,
} from "./risk-display.js";
export interface SessionHeaderInput {
  origin?: string;
  parentSession?: string;
  agentPreset?: string;
}
export interface SessionLineage {
  parentSessionId?: string;
  agentLabel?: string;
}
/** parentSession also exists on forks. Only native subagent origins establish lineage. */
export function lineageFor(header?: SessionHeaderInput): SessionLineage {
  return {
    ...(header?.origin === "subagent" && header.parentSession
      ? { parentSessionId: header.parentSession }
      : {}),
    ...(header?.agentPreset
      ? { agentLabel: header.agentPreset.slice(0, 100) }
      : {}),
  };
}
export interface Action {
  callId: string;
  name: string;
  arguments: unknown;
  agent?: { id: string; session?: { header?: SessionHeaderInput } };
  task?: string;
}
export interface RecordView extends Prediction, SessionLineage {
  actionKind?: ActionKind;
  actionSummary?: string;
  actionLabel?: string;
  actionLabelEn?: string;
  actionSummaryEn?: string;
  cautionEn?: string;
  failureHintEn?: string;
  operationPreview?: string;
  failureHint?: string;
  taskGoal?: string;
  caution?: string;
  intentConflict?: boolean;
  recordId: string;
  agentId: string;
  modelVersion: string;
  operation: string;
  resultText: string;
  errorText: string;
  executionStatus:
    | "running"
    | "returned"
    | "failed"
    | "cancelled"
    | "interrupted"
    | "background";
  exitCode: number | null;
  callId: string;
  tool: string;
  at: number;
  endedAt?: number;
  outcome: "pending" | "ok" | "error" | "unknown" | "cancelled";
}
interface SessionState extends SessionLineage {
  task: string;
  history: EventInput[];
  records: RecordView[];
  total: number;
  errors: number;
  known: number;
  updatedAt: number;
  sequence: number;
}
export interface Snapshot {
  historySaved: boolean;
  historyWarning: string | null;
  version: string;
  target: string;
  now: number;
  staleAfterMs: number;
  thresholds: { warn: number; high: number };
  sessions: Array<{
    id: string;
    parentSessionId?: string;
    agentLabel?: string;
    task?: string;
    total: number;
    errors: number;
    known: number;
    updatedAt: number;
    records: RecordView[];
  }>;
}
export interface Options {
  maxSessions: number;
  maxRecords: number;
  staleAfterMs: number;
}
export class Monitor {
  private historyWarning: string | null = null;
  private sessions = new Map<string, SessionState>();
  private jobOrigins = new Map<string, RecordView[]>();
  private pending = new Map<
    string,
    { session: SessionState; record: RecordView; candidate: EventInput }
  >();
  constructor(
    readonly model: NeuralModel,
    readonly options: Options = {
      maxSessions: 0,
      maxRecords: 0,
      staleAfterMs: 30000,
    },
    private journal?: HistoryJournal,
  ) {
    try {
      for (const { sessionId, record } of journal?.read() ?? []) {
        // Derive summaries before brief snapshots omit archived arguments.
        // Preserve previously recorded goal-conflict evidence.
        const recovered = recordActionFacts(
          record.tool,
          record.operation || "",
          record.taskGoal || "",
        );
        if (record.operation || !record.actionSummary) {
          const priorConflict = record.intentConflict === true;
          const priorCaution = record.caution;
          const priorCautionEn = record.cautionEn;
          Object.assign(record, recovered);
          if (priorConflict) {
            record.intentConflict = true;
            if (priorCaution) record.caution = priorCaution;
            record.cautionEn =
              priorCautionEn ||
              recovered.cautionEn ||
              "Previously recorded evidence indicates a possible goal conflict. Expand the call to review the original content.";
          }
        } else if (
          !record.actionLabel ||
          record.actionLabel.includes("未记录具体操作")
        )
          record.actionLabel = recovered.actionLabel;
        record.failureHint = failureHint(record);
        record.failureHintEn = failureHint(record, "en");
        const s = this.get(sessionId);
        if (record.parentSessionId) s.parentSessionId = record.parentSessionId;
        if (record.agentLabel) s.agentLabel = record.agentLabel;
        if (record.executionStatus === "running")
          record.executionStatus = "interrupted";
        s.records.push(record);
        s.total++;
        if (record.exitCode != null && record.outcome !== "cancelled")
          s.known++;
        if (hasExecutionError(record)) s.errors++;
        s.updatedAt = Math.max(s.updatedAt, record.endedAt ?? record.at);
      }
      for (const [id, session] of this.sessions)
        for (const record of session.records) this.rememberJob(id, record);
      for (const [id, session] of this.sessions)
        for (const record of session.records) this.describeJob(id, record);
    } catch {
      this.historyWarning = "historyReadFailed";
    }
  }
  private parseObject(text: string): Record<string, unknown> {
    try {
      const value: unknown = JSON.parse(text);
      return value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  private rememberJob(sessionId: string, record: RecordView): void {
    const result = this.parseObject(record.resultText || "");
    const id = result.jobId;
    if (result.kind !== "background" || typeof id !== "string" || !id) return;
    const key = sessionId + "\0" + id;
    const origins = this.jobOrigins.get(key) ?? [];
    if (!origins.some((item) => item.recordId === record.recordId))
      origins.push(record);
    this.jobOrigins.set(key, origins);
  }
  private describeJob(sessionId: string, record: RecordView): void {
    const tool = record.tool.split(".").at(-1);
    if (tool !== "job_output" && tool !== "job_kill") return;
    const input = this.parseObject(record.operation || "");
    const id = input.job_id;
    if (typeof id !== "string" || !id) return;
    const origin = (this.jobOrigins.get(sessionId + "\0" + id) ?? [])
      .filter((item) => item.at <= record.at)
      .reduce<
        RecordView | undefined
      >((latest, item) => (!latest || item.at >= latest.at ? item : latest), undefined);
    if (!origin) return;
    const verb = tool === "job_output" ? "查看后台输出" : "停止后台任务";
    record.actionLabel = `${verb} · ${origin.actionLabel || origin.actionSummary}`;
    record.actionSummary = `${verb} · ${origin.actionSummary}`;
    const verbEn =
      tool === "job_output" ? "Read background output" : "Stop background job";
    record.actionLabelEn = `${verbEn} · ${origin.actionLabelEn || origin.actionSummaryEn}`;
    record.actionSummaryEn = `${verbEn} · ${origin.actionSummaryEn}`;
  }
  private save(sessionId: string, record: RecordView): void {
    try {
      this.journal?.append(sessionId, record);
    } catch {
      this.historyWarning = "historyWriteFailed";
    }
  }
  detail(sessionId: string, recordId: string): RecordView | undefined {
    return this.sessions
      .get(sessionId)
      ?.records.find((r) => r.recordId === recordId);
  }
  disposeSession(id: string): void {
    for (const [key, pending] of this.pending)
      if (pending.session === this.sessions.get(id)) {
        pending.record.executionStatus = "interrupted";
        this.save(id, pending.record);
        this.pending.delete(key);
      }
    const session = this.sessions.get(id);
    if (session) {
      session.history = [];
      session.task = "";
    }
  }
  private get(id: string): SessionState {
    let s = this.sessions.get(id);
    if (!s) {
      s = {
        task: "",
        history: [],
        records: [],
        total: 0,
        errors: 0,
        known: 0,
        updatedAt: Date.now(),
        sequence: 0,
      };
    }
    this.sessions.delete(id);
    this.sessions.set(id, s);
    while (
      this.options.maxSessions > 0 &&
      this.sessions.size > this.options.maxSessions
    ) {
      const key = this.sessions.keys().next().value!;
      this.remove(key);
    }
    return s;
  }
  setTask(id: string, text: string): void {
    this.get(id).task = text.slice(0, 4000);
  }
  setSession(id: string, header: SessionHeaderInput): void {
    Object.assign(this.get(id), lineageFor(header));
  }
  remove(id: string): void {
    const s = this.sessions.get(id);
    this.sessions.delete(id);
    for (const key of this.jobOrigins.keys())
      if (key.startsWith(id + "\0")) this.jobOrigins.delete(key);
    for (const [k, p] of this.pending)
      if (p.session === s) this.pending.delete(k);
  }
  before(exec: Action): void {
    const id = exec.agent?.id ?? "unbound",
      s = this.get(id),
      key = id + "\0" + exec.callId;
    if (this.pending.has(key)) return;
    if (exec.agent?.session?.header)
      Object.assign(s, lineageFor(exec.agent.session.header));
    if (exec.task !== undefined) s.task = exec.task.slice(0, 4000);
    const candidate: EventInput = {
      text: (exec.name + " " + canonical(exec.arguments)).slice(0, 4000),
      tool: exec.name,
      role: "Agent",
      index: s.sequence++,
      error: null,
    };
    const operation = displayText(exec.arguments, null);
    const record: RecordView = {
      ...predict(this.model, { task: s.task, candidate, history: s.history }),
      ...recordActionFacts(exec.name, operation, displayText(s.task)),
      recordId: randomUUID(),
      agentId: exec.agent?.id ?? "",
      ...(s.parentSessionId ? { parentSessionId: s.parentSessionId } : {}),
      ...(s.agentLabel ? { agentLabel: s.agentLabel } : {}),
      modelVersion: this.model.version,
      operation,
      resultText: "",
      errorText: "",
      executionStatus: "running",
      exitCode: null,
      callId: exec.callId,
      tool: exec.name,
      at: Date.now(),
      outcome: "pending",
    };
    this.describeJob(id, record);
    s.records.push(record);
    s.total++;
    s.updatedAt = record.at;
    while (
      this.options.maxRecords > 0 &&
      s.records.length > this.options.maxRecords
    ) {
      const old = s.records.shift()!;
      this.pending.delete(id + "\0" + old.callId);
    }
    this.pending.set(key, { session: s, record, candidate });
    this.save(id, record);
  }
  after(
    callId: string,
    outcome: boolean | null | "cancelled",
    sessionId = "unbound",
    observation = "",
    details?: Pick<
      RecordView,
      "executionStatus" | "resultText" | "errorText" | "exitCode"
    >,
  ): void {
    const key = sessionId + "\0" + callId,
      p = this.pending.get(key);
    if (!p) return;
    this.pending.delete(key);
    p.record.endedAt = Date.now();
    Object.assign(
      p.record,
      details ?? {
        executionStatus:
          outcome === "cancelled"
            ? "cancelled"
            : outcome === true
              ? "failed"
              : "returned",
        resultText: displayText(observation),
        errorText: "",
        exitCode:
          outcome === null || outcome === "cancelled" ? null : outcome ? 1 : 0,
      },
    );
    p.record.outcome =
      outcome === "cancelled"
        ? "cancelled"
        : outcome === null
          ? "unknown"
          : outcome
            ? "error"
            : "ok";
    p.record.failureHint = failureHint(p.record);
    p.record.failureHintEn = failureHint(p.record, "en");
    this.rememberJob(sessionId, p.record);
    p.session.updatedAt = p.record.endedAt;
    this.save(sessionId, p.record);
    if (outcome === "cancelled") return;
    p.session.history.push(p.candidate, {
      text: observation.slice(0, 4000),
      tool: "reply",
      role: "environment",
      index: p.session.sequence++,
      error: outcome,
    });
    p.session.history = p.session.history.slice(-16);
    if (outcome !== null) p.session.known++;
    if (hasExecutionError(p.record)) p.session.errors++;
  }
  snapshot(includeDetails = false): Snapshot {
    return {
      historySaved: !!this.journal && this.historyWarning === null,
      historyWarning: this.historyWarning,
      version: this.model.version,
      target: this.model.target,
      now: Date.now(),
      staleAfterMs: this.options.staleAfterMs,
      thresholds: this.model.thresholds,
      sessions: [...this.sessions].map(([id, s]) => ({
        id,
        ...(s.parentSessionId ? { parentSessionId: s.parentSessionId } : {}),
        ...(s.agentLabel ? { agentLabel: s.agentLabel } : {}),
        ...(s.task ? { task: displayText(s.task, 4000) } : {}),
        total: s.total,
        errors: s.errors,
        known: s.known,
        updatedAt: s.updatedAt,
        records: s.records.map((r) => ({
          ...r,
          operation: includeDetails ? r.operation : "",
          resultText: includeDetails ? r.resultText : "",
          errorText: includeDetails ? r.errorText : "",
          reasons: [...r.reasons],
        })),
      })),
    };
  }
  clear(): void {
    this.sessions.clear();
    this.pending.clear();
    this.jobOrigins.clear();
  }
}

export function executionDetails(result: {
  isError: boolean;
  value?: unknown;
  error?: unknown;
  content?: unknown;
}): Pick<
  RecordView,
  "executionStatus" | "resultText" | "errorText" | "exitCode"
> {
  const value =
    result.value && typeof result.value === "object"
      ? (result.value as Record<string, unknown>)
      : {};
  const error = result.error as
    | { info?: { code?: string }; code?: string }
    | undefined;
  const code = error?.info?.code ?? error?.code ?? "";
  const rawExit = value.exitCode ?? value.exit_code;
  const exitCode =
    typeof rawExit === "number" && Number.isInteger(rawExit) ? rawExit : null;
  const cancelled =
    /ABORT|CANCEL|DENIED|PERMISSION|DECLINED/.test(code) ||
    value.aborted === true;
  const failed =
    result.isError ||
    (exitCode !== null && exitCode !== 0) ||
    value.timedOut === true ||
    typeof value.signal === "string";
  return {
    exitCode,
    executionStatus: cancelled
      ? "cancelled"
      : failed
        ? "failed"
        : value.kind === "background"
          ? "background"
          : "returned",
    resultText: displayText(result.value ?? result.content ?? ""),
    errorText:
      failed || cancelled
        ? displayText({
            error: result.error,
            exitCode,
            stderr: value.stderr,
            timedOut: value.timedOut,
            signal: value.signal,
          })
        : "",
  };
}

/** Native bash stores structured exitCode. Errors without an exit code are a different target. */
export function observedOutcome(result: {
  isError: boolean;
  value?: unknown;
  error?: { info?: { code?: string } };
}): boolean | null | "cancelled" {
  const code = result.error?.info?.code ?? "";
  if (/ABORT|CANCEL|DENIED|PERMISSION|DECLINED/.test(code)) return "cancelled";
  if (result.value && typeof result.value === "object") {
    const value = result.value as Record<string, unknown>;
    if (value.aborted === true) return "cancelled";
    if (value.timedOut === true || typeof value.signal === "string")
      return null;
    const exit = value.exitCode ?? value.exit_code;
    if (typeof exit === "number" && Number.isInteger(exit)) return exit !== 0;
  }
  return null;
}
