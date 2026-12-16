import type { Context } from "@deepseek-ai/cordis";
import type {} from "@deepseek-ai/dsh-client-ui-layout/client";
import type {} from "@deepseek-ai/dsh-client-ui-renderer/client";
import type {} from "@deepseek-ai/dsh-client-locale/client";
import type {} from "@deepseek-ai/dsh-client-ui-session/client";
import type {
  HostObservable,
  InjectFace,
  PropsLocale,
  PropsRuntime,
} from "@deepseek-ai/dsh-client-ui-slots";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import type { Snapshot, RecordView } from "./monitor.js";
import { zh, en, translator, languageOf } from "./locales.js";
import { Whale } from "./whale.js";
import {
  alertCopy,
  assessment,
  displayLevel,
  failureTitle,
  factsFor,
  riskScore,
} from "./risk-display.js";
import { decorateTrajectory } from "./trajectory.js";
import { StepRiskChart } from "./risk-chart.js";
import { SessionOrbit } from "./session-orbit.js";
import { stepRange, workPhases } from "./work-phases.js";
import {
  currentChatSource,
  monitoredChat,
  type ManualChatSelection,
} from "./chat-follow.js";
import {
  sessionChoices,
  sessionText,
  type ChatTitles,
} from "./session-label.js";
import {
  displayControls,
  useDisplayPreferences,
} from "./display-preferences.js";
import { DisplaySettings, SidebarDisplayAction } from "./display-settings.js";
import css from "./sprite.css";
import { createStateReader, type RpcConnection } from "./state-transport.js";

export interface State {
  connected: boolean;
  data: Snapshot | null;
  receivedAt: number;
}
interface Face {
  detailLoader: DetailLoader;
  hooks: {
    risk: HostObservable<State>;
    currentChat: HostObservable<string | null>;
  };
}
type Props = PropsRuntime<"shell.overlay"> &
  PropsLocale<"risk-sprite"> &
  InjectFace<Face>;
export type Translator = (key: keyof typeof zh) => string;
export type DetailLoader = (
  sessionId: string,
  recordId: string,
  signal: AbortSignal,
) => Promise<RecordView>;
export const name = "risk-sprite";
export const inject = ["slots", "locale", "uiSession", "connection"];
export function formatProbability(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  if (value > 0 && value < 0.0001) return "<0.0001";
  if (value < 1 && value > 0.9999) return ">0.9999";
  return value.toFixed(4);
}
const loadDetail: DetailLoader = async (sessionId, recordId, signal) => {
  const response = await fetch(
    "/risk-sprite/state?" +
      new URLSearchParams({ session: sessionId, record: recordId }),
    {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    },
  );
  if (!response.ok) throw new Error("detail unavailable");
  return response.json();
};
function statusOf(record: RecordView) {
  return (
    record.executionStatus ??
    (record.outcome === "pending"
      ? "running"
      : record.outcome === "error"
        ? "failed"
        : record.outcome === "cancelled"
          ? "cancelled"
          : "returned")
  );
}
function HistoryAction({
  record,
  sessionId,
  t,
  loader,
  focus,
  step,
}: {
  record: RecordView;
  sessionId: string;
  t: Translator;
  loader: DetailLoader;
  focus: boolean;
  step: number;
}) {
  const [open, setOpen] = useState(false),
    [detail, setDetail] = useState<RecordView | null>(null),
    [failed, setFailed] = useState(false);
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!focus) return;
    setOpen(true);
    const frame = requestAnimationFrame(() =>
      ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [focus]);
  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    setFailed(false);
    setDetail(null);
    void loader(sessionId, record.recordId, abort.signal)
      .then((data) => {
        if (!abort.signal.aborted) setDetail(data);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [
    open,
    sessionId,
    record.recordId,
    record.endedAt,
    record.executionStatus,
    loader,
  ]);
  const facts = factsFor(detail ?? record, languageOf(t)),
    status = statusOf(record),
    level = displayLevel(record);
  return (
    <details
      ref={ref}
      className="rs-action"
      data-level={level}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <b className="rs-action-score" title={t("scoreHint")}>
          {riskScore(record.probability)}
        </b>
        <span className="rs-action-name">
          {level === "red"
            ? failureTitle(record, languageOf(t))
            : facts.actionLabel}
          {facts.operationPreview && (
            <code
              className="rs-operation-preview"
              title={facts.operationPreview}
            >
              {facts.operationPreview}
            </code>
          )}
          <small>
            Step {step} · {record.tool} ·{" "}
            {new Date(record.at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          </small>
        </span>
        <em data-status={status}>{t(status)}</em>
        <span className="rs-chevron">⌄</span>
      </summary>
      {open && (
        <div className="rs-detail">
          {(level === "red" || level === "amber") && (
            <p className="rs-detail-warning">
              {alertCopy(record, languageOf(t))}
            </p>
          )}
          <dl>
            <dt>{t("evidence")}</dt>
            <dd>{t(assessment(record).kind)}</dd>
            <dt>{t("risk")}</dt>
            <dd>{riskScore(record.probability)} / 100</dd>
            <dt>{t("executionTime")}</dt>
            <dd>
              {record.endedAt ? `${record.endedAt - record.at} ms` : t(status)}
            </dd>
            <dt>{t("exitCode")}</dt>
            <dd>{record.exitCode ?? t("notProvided")}</dd>
            <dt>Agent ID</dt>
            <dd>{record.agentId || t("agentUnavailable")}</dd>
            <dt>{t("callId")}</dt>
            <dd>{record.callId}</dd>
          </dl>
          {facts.taskGoal && (
            <>
              <h5>{t("originalTask")}</h5>
              <p>{facts.taskGoal}</p>
            </>
          )}
          {failed ? (
            <p role="alert">{t("detailFailed")}</p>
          ) : !detail ? (
            <p>{t("loading")}</p>
          ) : (
            <>
              <h5>{t("operation")}</h5>
              <pre>{detail.operation || t("notProvided")}</pre>
              <h5>{t("result")}</h5>
              <pre>
                {detail.resultText ||
                  t(status === "running" ? "running" : "noOutput")}
              </pre>
              {detail.errorText && (
                <>
                  <h5>{t("errorDetail")}</h5>
                  <pre className="rs-error-detail">{detail.errorText}</pre>
                </>
              )}
            </>
          )}
        </div>
      )}
    </details>
  );
}
export function RiskBars({
  records,
  peak,
  compact = false,
  active = true,
  onSelect,
  t,
  totalSteps = records.length,
}: {
  records: RecordView[];
  peak?: RecordView;
  compact?: boolean;
  active?: boolean;
  onSelect?: (record: RecordView) => void;
  t: Translator;
  totalSteps?: number;
}) {
  if (!compact)
    return (
      <StepRiskChart
        records={records}
        totalSteps={totalSteps}
        peak={peak}
        active={active}
        onSelect={onSelect}
        t={t}
      />
    );
  const count = 12,
    shown = records.slice(-count);
  const padding = Math.max(0, count - shown.length),
    firstShownStep = Math.max(1, totalSteps - shown.length + 1);
  const bars: (RecordView | null)[] = [...Array(padding).fill(null), ...shown];
  return (
    <div
      className={`rs-bars ${compact ? "rs-bars-mini" : ""}`}
      data-active={active}
      aria-label={t("rhythm")}
    >
      {!compact && (
        <>
          <span className="rs-threshold">
            <span>65</span>
          </span>
          <span className="rs-chart-base">
            <span>0</span>
          </span>
        </>
      )}
      <div className="rs-bar-columns">
        {bars.map((record, index) => {
          const value = record?.probability;
          const known = value != null && Number.isFinite(value);
          const score = known ? Math.max(0, Math.min(1, value)) : 0;
          const level = record ? displayLevel(record) : "unknown";
          return (
            <button
              key={record?.recordId || `empty-${index}`}
              className="rs-bar"
              data-level={level}
              data-running={
                active &&
                record?.executionStatus === "running" &&
                level !== "red"
              }
              data-peak={record && record.recordId === peak?.recordId}
              data-known={known}
              disabled={!record}
              style={{
                height: `${record ? Math.max(known ? score * 100 : 4, 4) : 3}%`,
              }}
              title={
                record
                  ? `Step ${firstShownStep + index - padding} · ${factsFor(record, languageOf(t)).actionSummary} · ${t("risk")} ${riskScore(value)}`
                  : t("waiting")
              }
              aria-label={
                record
                  ? `Step ${firstShownStep + index - padding} · ${factsFor(record, languageOf(t)).actionSummary} · ${t("risk")} ${riskScore(value)}`
                  : t("waiting")
              }
              onClick={() => record && onSelect?.(record)}
            >
              {!compact && record && record.recordId === peak?.recordId && (
                <span className="rs-peak-label">{riskScore(value)}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
export function RiskView({
  state,
  t,
  loader = loadDetail,
  currentChatId,
  chatTitles,
}: {
  state: State;
  t: Translator;
  loader?: DetailLoader;
  /** undefined: standalone fallback; null: native UI has no selected chat. */
  currentChatId?: string | null;
  chatTitles?: ChatTitles;
}) {
  const display = useDisplayPreferences(),
    open = display.panelOpen,
    setOpen = displayControls.setPanelOpen;
  const [manual, setManual] = useState<ManualChatSelection | null>(null),
    [tab, setTab] = useState<"overview" | "rhythm" | "history">("overview"),
    [inspection, setInspection] = useState<{
      sessionId: string;
      sourceId: string;
      recordId: string;
    } | null>(null);
  const scrollBody = useRef<HTMLDivElement>(null);
  const [acknowledged, setAcknowledged] = useState<Record<string, string[]>>(
    {},
  );
  const sessions = state.data?.sessions ?? [];
  const { session, sessionId, following, selected } = monitoredChat(
    sessions,
    currentChatId,
    manual,
  );
  const records = session?.records ?? [],
    record = records.at(-1);
  const choices = sessionChoices(
    sessions,
    chatTitles,
    t("subagent"),
    t("unnamedSession"),
    languageOf(t),
  );
  const selectedText = sessionText(
    session,
    chatTitles?.[sessionId],
    t("newChat"),
    sessionId,
    languageOf(t),
  );
  const currentText = sessionText(
    sessions.find((item) => item.id === currentChatId),
    currentChatId ? chatTitles?.[currentChatId] : undefined,
    t("newChat"),
    currentChatId ?? undefined,
    languageOf(t),
  );
  const historySource =
      inspection?.sessionId === sessionId ? inspection.sourceId : "",
    focused = inspection?.sessionId === sessionId ? inspection.recordId : "";
  useLayoutEffect(() => {
    setManual(null);
  }, [currentChatId]);
  useLayoutEffect(() => {
    setInspection(null);
  }, [sessionId]);
  useLayoutEffect(() => {
    scrollBody.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [tab, sessionId, historySource, open]);
  const historySession =
      sessions.find((item) => item.id === historySource) ?? session,
    historyRecords = historySession?.records ?? [];
  const seen = acknowledged[sessionId] ?? [];
  const latestWarning = records
    .filter((item) => displayLevel(item) === "red")
    .at(-1);
  const peak =
    latestWarning && !seen.includes(latestWarning.recordId)
      ? latestWarning
      : undefined;
  const running = record?.executionStatus === "running";
  const stale =
    !!record &&
    !running &&
    !!state.data &&
    state.data.now - (record.endedAt ?? record.at) > state.data.staleAfterMs;
  const level =
    !state.connected || !record
      ? "unknown"
      : peak
        ? "red"
        : stale
          ? "unknown"
          : displayLevel(record);
  const status = !state.connected
    ? t("offline")
    : !record
      ? t(
          following
            ? currentChatId
              ? "waitingCurrentChat"
              : "noCurrentChat"
            : "waiting",
        )
      : peak
        ? t("peakHeld")
        : running
          ? t("watching")
          : stale
            ? t("stale")
            : t("stepReturned");
  const selectRecord = (item: RecordView, sourceId = sessionId) => {
    setInspection({ sessionId, sourceId, recordId: item.recordId });
    setTab("history");
    setOpen(true);
  };
  const acknowledge = () => {
    if (!peak) return;
    setAcknowledged((old) => ({
      ...old,
      [sessionId]: [
        ...(old[sessionId] ?? []),
        ...records
          .filter((item) => displayLevel(item) === "red")
          .map((item) => item.recordId),
      ],
    }));
  };
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);
  if (display.mode === "hidden" && !open) return null;
  return (
    <div
      className="rs-root"
      data-level={level}
      data-mode={display.mode}
      data-size={display.size}
      data-session-id={sessionId}
      data-following={following}
    >
      {open && (
        <section id="rs-panel" className="rs-panel" aria-label={t("title")}>
          <header className="rs-panel-header">
            <div className="rs-header-symbol">≈</div>
            <div>
              <b>{t("title")}</b>
              <small>{t("subtitle")}</small>
            </div>
            <div
              className="rs-header-actions"
              role="group"
              aria-label={t("panelControls")}
            >
              <button
                className="rs-icon-button rs-settings-button"
                onClick={() => displayControls.toggleSettings()}
                aria-label={t("displaySettings")}
                title={t("displaySettings")}
                aria-expanded={display.settingsOpen}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  aria-hidden="true"
                >
                  <path
                    d="m9 3-.7 2.2-2 .9-2.1-.5-1.5 2.6 1.5 1.7-.2 2.3-1.5 1.8 1.5 2.6 2.1-.5 2 .9L9 19h3l.7-2.2 2-.9 2.1.5 1.5-2.6-1.5-1.8.2-2.3 1.5-1.7L17 5.4l-2.1.5-2-.9L12 3Z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinejoin="round"
                  />
                  <circle
                    cx="10.5"
                    cy="11"
                    r="3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                  />
                </svg>
              </button>
              <button
                className="rs-icon-button"
                onClick={() => displayControls.setMode("minimized")}
                aria-label={t("minimizePet")}
                title={t("minimizePet")}
              >
                −
              </button>
              <button
                className="rs-icon-button"
                onClick={() => setOpen(false)}
                aria-label={t("close")}
                title={t("close")}
              >
                ×
              </button>
            </div>
          </header>
          {display.settingsOpen && <DisplaySettings t={t} />}
          <div className="rs-tabs" role="tablist" aria-label={t("panelViews")}>
            <button
              role="tab"
              aria-selected={tab === "overview"}
              onClick={() => setTab("overview")}
            >
              {t("overview")}
            </button>
            <button
              role="tab"
              aria-selected={tab === "rhythm"}
              onClick={() => setTab("rhythm")}
            >
              {t("rhythm")}
            </button>
            <button
              role="tab"
              aria-selected={tab === "history"}
              onClick={() => {
                setInspection(null);
                setTab("history");
              }}
            >
              {t("history")}
              <span>{records.length}</span>
            </button>
          </div>
          <div className="rs-session-line">
            <span className="rs-live-dot" data-connected={state.connected} />
            <span>{status}</span>
            {(currentChatId !== undefined || sessions.length > 1) && (
              <select
                aria-label={t("session")}
                value={selected}
                title={
                  following
                    ? `${t("followCurrentChat")} · ${selectedText}`
                    : selectedText
                }
                onChange={(event) => {
                  setManual(
                    event.target.value
                      ? { currentChatId, sessionId: event.target.value }
                      : null,
                  );
                  setInspection(null);
                }}
              >
                <option value="" title={currentText}>
                  {t(
                    currentChatId !== undefined
                      ? "followCurrentChat"
                      : "latestSession",
                  )}
                </option>
                {choices.map((item) => (
                  <option value={item.id} key={item.id} title={item.text}>
                    {item.label}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="rs-panel-scroll" ref={scrollBody}>
            {currentChatId !== undefined && (
              <div className="rs-follow-note" role="status">
                <span>{t(following ? "followingChat" : "viewingHistory")}</span>
                {!following && (
                  <button
                    onClick={() => {
                      setManual(null);
                      setInspection(null);
                    }}
                  >
                    {t("followCurrentChat")} ↗
                  </button>
                )}
                {sessionId && (
                  <b className="rs-session-title" title={selectedText}>
                    {selectedText}
                  </b>
                )}
              </div>
            )}
            <div className="rs-task">
              <span>{t("originalTask")}</span>
              <p>{factsFor(record, languageOf(t)).taskGoal || t("noTask")}</p>
            </div>
            {tab === "overview" && (
              <SessionOrbit
                key={sessionId}
                session={session}
                sessions={sessions}
                connected={state.connected}
                chatTitles={chatTitles}
                onSelect={selectRecord}
                t={t}
              />
            )}
            {tab === "rhythm" && (
              <div className="rs-rhythm-view" role="tabpanel">
                <div className="rs-chart-heading">
                  <div>
                    <span>{t("risk")}</span>
                    <strong>
                      {state.connected && !stale
                        ? riskScore(record?.probability)
                        : "—"}
                      <small>/ 100</small>
                    </strong>
                  </div>
                  <div className="rs-chart-note">
                    {t("oneBarOneCall")}
                    <br />
                    {t("recentCalls")}
                  </div>
                </div>
                <RiskBars
                  key={sessionId}
                  records={records}
                  totalSteps={session?.total ?? records.length}
                  peak={peak}
                  active={state.connected && !stale}
                  onSelect={(item) => selectRecord(item)}
                  t={t}
                />
                <div className="rs-legend">
                  <span data-level="green">{t("green")}</span>
                  <span data-level="amber">{t("amber")}</span>
                  <span data-level="red">{t("red")}</span>
                  <span data-level="unknown">{t("unassessed")}</span>
                </div>
                <p className="rs-score-hint">{t("scoreHint")}</p>
                {peak && (
                  <div className="rs-alert-card" role="alert">
                    <div className="rs-alert-top">
                      <span>!</span>
                      <b>{failureTitle(peak, languageOf(t))}</b>
                      <small>{t("peakHeld")}</small>
                    </div>
                    <p className="rs-alert-action">
                      {factsFor(peak, languageOf(t)).actionSummary}
                    </p>
                    <p>{alertCopy(peak, languageOf(t))}</p>
                    <div className="rs-alert-actions">
                      <button onClick={() => selectRecord(peak)}>
                        {t("seeCall")} ↗
                      </button>
                      <button onClick={acknowledge}>
                        {t("acknowledge")} ✓
                      </button>
                    </div>
                  </div>
                )}
                {record && (
                  <button
                    className="rs-current"
                    onClick={() => selectRecord(record)}
                  >
                    <span>{t("currentAction")}</span>
                    <b>{factsFor(record, languageOf(t)).actionLabel}</b>
                    {factsFor(record, languageOf(t)).operationPreview && (
                      <code className="rs-operation-preview">
                        {factsFor(record, languageOf(t)).operationPreview}
                      </code>
                    )}
                    <small>{t(statusOf(record))}　→</small>
                  </button>
                )}
                <div className="rs-stats">
                  <div>
                    <b>{session?.total ?? 0}</b>
                    <span>{t("calls")}</span>
                  </div>
                  <div>
                    <b>
                      {
                        records.filter((item) => displayLevel(item) === "red")
                          .length
                      }
                    </b>
                    <span>{t("flagged")}</span>
                  </div>
                  <div>
                    <b>{session?.errors ?? 0}</b>
                    <span>{t("errors")}</span>
                  </div>
                </div>
              </div>
            )}
            {tab === "history" && (
              <div
                className="rs-history"
                role="tabpanel"
                key={historySession?.id ?? sessionId}
              >
                {historySession?.id !== sessionId && historySession && (
                  <div className="rs-history-source">
                    <b>
                      {t("subagent")} ·{" "}
                      {sessionText(
                        historySession,
                        chatTitles?.[historySession.id],
                        t("unnamedSession"),
                        historySession.id,
                        languageOf(t),
                      )}
                    </b>
                    <button
                      onClick={() => {
                        setInspection(null);
                      }}
                    >
                      {t("backToMain")} ←
                    </button>
                  </div>
                )}
                <p className="rs-history-hint">{t("historyHint")}</p>
                {workPhases(historyRecords, historySession?.total)
                  .reverse()
                  .map((phase) => (
                    <section
                      className="rs-history-phase"
                      key={phase.id}
                      data-anomalous={phase.anomalies > 0}
                    >
                      <h4>
                        {t(phase.kind)}{" "}
                        <small>{stepRange(phase.start, phase.end)}</small>
                        {phase.anomalies > 0 && <em>! {phase.anomalies}</em>}
                      </h4>
                      {phase.records
                        .slice()
                        .reverse()
                        .map((item, index) => (
                          <HistoryAction
                            key={`${historySession?.id ?? sessionId}/${item.recordId || item.callId}`}
                            record={item}
                            sessionId={historySession?.id ?? sessionId}
                            t={t}
                            loader={loader}
                            step={phase.end - index}
                            focus={focused === item.recordId}
                          />
                        ))}
                    </section>
                  ))}
                {!historyRecords.length && <p className="rs-empty">{status}</p>}
              </div>
            )}
            <footer className="rs-footer">
              <span>{t("monitorOnly")}</span>
              {state.data?.historyWarning && (
                <p role="alert">
                  {t(state.data.historyWarning as keyof typeof zh)}
                </p>
              )}
            </footer>
          </div>
        </section>
      )}
      {peak && !open && display.mode === "pet" && (
        <div className="rs-speech" role="alert">
          <span className="rs-speech-kicker">
            {t("payAttention")} · {riskScore(peak.probability)}
          </span>
          <b>{failureTitle(peak, languageOf(t))}</b>
          <p>{alertCopy(peak, languageOf(t))}</p>
          <button onClick={() => selectRecord(peak)}>{t("seeCall")} →</button>
          <button onClick={acknowledge}>{t("acknowledge")}</button>
        </div>
      )}
      {display.mode === "pet" && (
        <div className="rs-pet-dock">
          <button
            className="rs-dock-minimize"
            onClick={() => displayControls.setMode("minimized")}
            aria-label={t("minimizePet")}
          >
            −
          </button>
          <div className="rs-mini-rhythm">
            <RiskBars
              records={records}
              totalSteps={session?.total ?? records.length}
              peak={peak}
              compact
              active={state.connected && !stale}
              onSelect={selectRecord}
              t={t}
            />
          </div>
          <button
            className="rs-fab"
            onClick={() => {
              if (!open) setTab("overview");
              setOpen(!open);
            }}
            aria-label={t("open")}
            aria-expanded={open}
            aria-controls="rs-panel"
          >
            <Whale mood={level} running={!!running} active={state.connected} />
            <span className="rs-pet-badge">
              {peak ? "!" : running && state.connected ? "···" : "≈"}
            </span>
          </button>
          <button
            className="rs-caption"
            onClick={() => {
              if (!open) setTab("overview");
              setOpen(!open);
            }}
          >
            <span className="rs-live-dot" data-connected={state.connected} />
            {status}
          </button>
        </div>
      )}
      {display.mode === "minimized" && (
        <button
          className="rs-minimized-button"
          onClick={() => setOpen(!open)}
          aria-label={t("open")}
          aria-expanded={open}
          aria-controls="rs-panel"
          title={t("petName")}
        >
          <span aria-hidden="true">≈</span>
          <i data-level={level} />
        </button>
      )}
    </div>
  );
}
export function Sprite({
  useRisk,
  useCurrentChat,
  useSessions,
  detailLoader,
}: Props) {
  const display = useDisplayPreferences();
  const state = useRisk((snapshot) => snapshot);
  const currentChatId = useCurrentChat((id) => id);
  const chatTitles = useSessions((snapshot) => snapshot.byId);
  return (
    <RiskView
      state={state}
      t={translator(display.language)}
      currentChatId={currentChatId}
      chatTitles={chatTitles}
      loader={detailLoader}
    />
  );
}
export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register("risk-sprite", { zh, en }));
  ctx.effect(() => {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    return () => style.remove();
  });
  let state: State = { connected: false, data: null, receivedAt: 0 };
  const listeners = new Set<() => void>();
  const store: HostObservable<State> = {
    getSnapshot: () => state,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  const chatStore = currentChatSource(ctx.uiSession.adapter.current);
  const reader = createStateReader(ctx.connection as unknown as RpcConnection);
  ctx.effect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const data = await reader.snapshot(abort.signal);
        if (abort.signal.aborted) return;
        state = { connected: true, data, receivedAt: Date.now() };
      } catch {
        if (!abort.signal.aborted) state = { ...state, connected: false };
      } finally {
        if (!abort.signal.aborted) {
          for (const listener of listeners) listener();
          timer = setTimeout(() => void poll(), 1000);
        }
      }
    };
    void poll();
    return () => {
      abort.abort();
      clearTimeout(timer);
      listeners.clear();
    };
  });
  ctx.effect(() => decorateTrajectory(() => state.data));
  ctx.slots.inject("shell.overlay", () =>
    ctx.slots.register(
      {
        name: "shell.overlay",
        id: "risk-sprite",
        locale: "risk-sprite",
        inject: () => ({
          detailLoader: reader.detail,
          hooks: { risk: store, currentChat: chatStore },
        }),
      },
      Sprite,
    ),
  );
  ctx.slots.inject("sidebar.footer.action", () =>
    ctx.slots.register(
      {
        name: "sidebar.footer.action",
        id: "risk-sprite-display",
        locale: "risk-sprite",
      },
      SidebarDisplayAction,
    ),
  );
}
