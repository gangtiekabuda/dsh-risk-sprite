import { useEffect, useState } from "react";
import type { RecordView } from "./monitor.js";
import type { Translator } from "./client.js";
import { languageOf } from "./locales.js";
import { assessment, alertCopy, displayLevel } from "./risk-display.js";
import {
  abnormalRanges,
  sessionFamily,
  stepRange,
  type SessionView,
} from "./work-phases.js";
import { StepRing, type OrbitException } from "./step-ring.js";
import { sessionText, type ChatTitles } from "./session-label.js";

export function SessionOrbit({
  session,
  sessions,
  connected,
  chatTitles,
  onSelect,
  t,
}: {
  session?: SessionView;
  sessions: SessionView[];
  connected: boolean;
  chatTitles?: ChatTitles;
  onSelect: (record: RecordView, sessionId: string) => void;
  t: Translator;
}) {
  const [selectedException, setSelectedException] = useState<string | null>(
      null,
    ),
    [paused, setPaused] = useState(false),
    [expanded, setExpanded] = useState(false),
    [reduce, setReduce] = useState(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)"),
      change = () => setReduce(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    setExpanded(false);
    setSelectedException(null);
    setPaused(false);
  }, [session?.id]);
  const family = session ? sessionFamily(session, sessions) : [],
    children = family.slice(1),
    all = family.flatMap((item) => item.records),
    exceptions: OrbitException[] = family.flatMap((item) =>
      abnormalRanges(item.records, item.total, languageOf(t)).map((range) => ({
        id: `${item.id}/${range.records[0].recordId}`,
        sessionId: item.id,
        label: range.label,
        meta: `${item.id !== session?.id ? `${t("subagent")} · ${sessionText(item, chatTitles?.[item.id], t("unnamedSession"), item.id, languageOf(t))} · ` : ""}${stepRange(range.start, range.end)} · ${t(range.kind)}`,
        record: range.records[0],
        child: item.id !== session?.id,
        count: range.records.length,
      })),
    );
  const picked = exceptions.find((item) => item.id === selectedException),
    moving =
      connected && !paused && !reduce && (session?.records.length ?? 0) > 1;
  const pick = (item: OrbitException) => {
    setPaused(true);
    setSelectedException(item.id);
  };
  return (
    <div className="rs-overview" role="tabpanel">
      <div className="rs-orbit-heading">
        <div>
          <b>{t("sessionReplay")}</b>
          <small>{t("phaseHint")}</small>
        </div>
        <button
          className="rs-replay-toggle"
          onClick={() => {
            setPaused(!paused);
            setSelectedException(null);
          }}
          disabled={reduce || !connected || (session?.records.length ?? 0) < 2}
          aria-pressed={paused || reduce}
          aria-label={t(moving ? "pauseReplay" : "playReplay")}
        >
          {moving ? "Ⅱ" : "▷"}{" "}
          {t(reduce ? "staticReplay" : moving ? "pauseReplay" : "playReplay")}
        </button>
      </div>
      {exceptions.length > 0 && (
        <div className="rs-orbit-anomaly-strip" aria-label={t("ejected")}>
          <span>{t("ejected")}</span>
          {exceptions.slice(0, 2).map((item) => (
            <button
              key={item.id}
              title={`${item.label} · ${alertCopy(item.record, languageOf(t))}`}
              onClick={() => pick(item)}
              aria-pressed={picked?.id === item.id}
            >
              {item.child ? "◇" : "!"} {item.label}
            </button>
          ))}
          {exceptions.length > 2 && <small>+{exceptions.length - 2}</small>}
        </div>
      )}
      <StepRing
        key={session?.id ?? "empty"}
        records={session?.records ?? []}
        total={session?.total ?? 0}
        sessionId={session?.id ?? ""}
        moving={moving}
        exception={picked}
        onInteract={() => {
          setPaused(true);
          setSelectedException(null);
        }}
        onSelect={onSelect}
        t={t}
      />
      <p className="rs-orbit-hint">{t(reduce ? "staticHint" : "orbitHint")}</p>
      <div className="rs-overview-counts">
        {(["green", "amber", "red", "unknown"] as const).map((level) => (
          <span key={level} data-level={level}>
            <b>
              {all.filter((record) => displayLevel(record) === level).length}
            </b>
            {t(
              level === "red"
                ? "anomaly"
                : level === "unknown"
                  ? "unassessed"
                  : level,
            )}
          </span>
        ))}
      </div>
      <div className="rs-ejected-zone">
        <div className="rs-ejected-heading">
          <b>{t("ejected")}</b>
          <span>
            {exceptions.length} {t("markedRegions")}
          </span>
        </div>
        {exceptions.length === 0 ? (
          <p className="rs-no-anomalies">{t("noAnomalies")}</p>
        ) : (
          <div className="rs-ejected-list">
            {(expanded ? exceptions : exceptions.slice(0, 4)).map((item) => (
              <button
                className="rs-ejected-card"
                key={item.id}
                data-child={item.child}
                data-reason={assessment(item.record).kind}
                onClick={() => onSelect(item.record, item.sessionId)}
              >
                <span className="rs-ejected-icon">
                  {item.child ? "◇" : "!"}
                </span>
                <span>
                  <b>{item.label}</b>
                  <small>
                    {item.meta}
                    {item.child && ` · ${item.count} ${t("anomaly")}`}
                  </small>
                  <p>{alertCopy(item.record, languageOf(t))}</p>
                </span>
                <i aria-hidden="true">↗</i>
              </button>
            ))}
          </div>
        )}
        {exceptions.length > 4 && (
          <button
            className="rs-show-exceptions"
            onClick={() => setExpanded(!expanded)}
          >
            {t(expanded ? "collapseAnomalies" : "showAnomalies")} ·{" "}
            {exceptions.length}
          </button>
        )}
      </div>
      {children.length > 0 && (
        <div className="rs-child-agents">
          <b>
            {t("subagents")} · {children.length}
          </b>
          {children.map((child) => {
            const abnormal = child.records.filter(
              (record) => displayLevel(record) === "red",
            );
            return (
              <button
                key={child.id}
                data-level={abnormal.length ? "red" : "green"}
                disabled={!child.records.length}
                onClick={() =>
                  onSelect(abnormal[0] ?? child.records[0], child.id)
                }
              >
                <span
                  title={sessionText(
                    child,
                    chatTitles?.[child.id],
                    t("unnamedSession"),
                    child.id,
                    languageOf(t),
                  )}
                >
                  ◇{" "}
                  {sessionText(
                    child,
                    chatTitles?.[child.id],
                    t("unnamedSession"),
                    child.id,
                    languageOf(t),
                  )}
                </span>
                <small>
                  {child.total} {t("sessionCalls")} ·{" "}
                  {abnormal.length
                    ? `${abnormal.length} ${t("anomaly")}`
                    : t("noAnomaliesShort")}{" "}
                  ↗
                </small>
              </button>
            );
          })}
        </div>
      )}
      <p className="rs-overview-footnote">{t("overviewScope")}</p>
    </div>
  );
}
