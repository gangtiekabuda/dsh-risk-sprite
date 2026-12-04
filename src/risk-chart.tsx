import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RecordView } from "./monitor.js";
import type { Translator } from "./client.js";
import { languageOf } from "./locales.js";
import {
  assessment,
  alertCopy,
  failureTitle,
  displayLevel,
  factsFor,
  riskScore,
} from "./risk-display.js";
import {
  abnormalRanges,
  stepRange,
  workKind,
  workPhases,
} from "./work-phases.js";

const STEP_WIDTH = 36;
export function StepRiskChart({
  records,
  totalSteps = records.length,
  peak,
  active,
  onSelect,
  t,
}: {
  records: RecordView[];
  totalSteps?: number;
  peak?: RecordView;
  active: boolean;
  onSelect?: (record: RecordView) => void;
  t: Translator;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const follow = useRef(true),
    previousFirst = useRef(1);
  const drag = useRef<{
    id: number;
    x: number;
    left: number;
    moved: boolean;
  } | null>(null);
  const skipClick = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [range, setRange] = useState({
    start: 0,
    end: 0,
    atStart: true,
    atEnd: true,
  });
  const firstStep = Math.max(1, totalSteps - records.length + 1);
  const phases = workPhases(records, totalSteps),
    marked = abnormalRanges(records, totalSteps, languageOf(t)),
    visiblePhases = phases.filter(
      (phase) =>
        phase.end >= firstStep + range.start &&
        phase.start <= firstStep + range.end,
    );
  const measure = () => {
    const element = viewport.current;
    if (!element) return;
    const max = Math.max(0, element.scrollWidth - element.clientWidth);
    const atEnd = max - element.scrollLeft <= 8;
    follow.current = atEnd;
    const next = {
      start: Math.min(
        Math.max(0, records.length - 1),
        Math.max(
          0,
          Math.ceil((element.scrollLeft - STEP_WIDTH / 2) / STEP_WIDTH),
        ),
      ),
      end: Math.min(
        Math.max(0, records.length - 1),
        Math.max(
          0,
          Math.floor(
            (element.scrollLeft + element.clientWidth - STEP_WIDTH / 2) /
              STEP_WIDTH,
          ),
        ),
      ),
      atStart: element.scrollLeft <= 1,
      atEnd,
    };
    setRange((old) =>
      Object.keys(next).every(
        (key) =>
          old[key as keyof typeof old] === next[key as keyof typeof next],
      )
        ? old
        : next,
    );
  };
  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    if (follow.current) element.scrollLeft = element.scrollWidth;
    else
      element.scrollLeft = Math.max(
        0,
        element.scrollLeft - (firstStep - previousFirst.current) * STEP_WIDTH,
      );
    previousFirst.current = firstStep;
    measure();
  }, [records.length, firstStep]);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      if (follow.current) element.scrollLeft = element.scrollWidth;
      measure();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [records.length]);
  const move = (direction: number) => {
    const element = viewport.current;
    if (element)
      element.scrollBy({
        left: direction * Math.max(STEP_WIDTH, element.clientWidth * 0.8),
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
  };
  const latest = () => {
    follow.current = true;
    if (viewport.current)
      viewport.current.scrollLeft = viewport.current.scrollWidth;
    measure();
  };
  const finishDrag = () => {
    skipClick.current = !!drag.current?.moved;
    drag.current = null;
    setDragging(false);
  };
  return (
    <div className="rs-step-chart">
      <div className="rs-bars rs-bars-scrollable">
        <div className="rs-chart-y" aria-hidden="true">
          <span className="rs-y-high">65</span>
          <span className="rs-y-zero">0</span>
        </div>
        <div
          ref={viewport}
          className="rs-chart-scroll"
          role="region"
          aria-label={t("stepChart")}
          tabIndex={0}
          data-following={range.atEnd}
          data-dragging={dragging}
          onScroll={measure}
          onPointerDown={(event) => {
            skipClick.current = false;
            if (event.pointerType !== "mouse" || event.button !== 0) return;
            drag.current = {
              id: event.pointerId,
              x: event.clientX,
              left: event.currentTarget.scrollLeft,
              moved: false,
            };
          }}
          onPointerMove={(event) => {
            const current = drag.current;
            if (!current || current.id !== event.pointerId) return;
            const delta = event.clientX - current.x;
            if (!current.moved && Math.abs(delta) < 6) return;
            current.moved = true;
            setDragging(true);
            event.currentTarget.setPointerCapture(event.pointerId);
            event.preventDefault();
            event.currentTarget.scrollLeft = current.left - delta;
          }}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onClickCapture={(event) => {
            if (!skipClick.current) return;
            skipClick.current = false;
            event.preventDefault();
            event.stopPropagation();
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              move(event.key === "ArrowLeft" ? -1 : 1);
            }
            if (event.key === "Home") {
              event.preventDefault();
              event.currentTarget.scrollLeft = 0;
            }
            if (event.key === "End") {
              event.preventDefault();
              latest();
            }
          }}
        >
          {records.length ? (
            <div
              className="rs-chart-track"
              style={{ width: records.length * STEP_WIDTH }}
            >
              <div className="rs-phase-rail" aria-label={t("workPhases")}>
                {phases.map((phase) => (
                  <button
                    key={phase.id}
                    className="rs-phase-band"
                    data-anomalous={phase.anomalies > 0}
                    style={{
                      left: (phase.start - firstStep) * STEP_WIDTH,
                      width: (phase.end - phase.start + 1) * STEP_WIDTH - 3,
                    }}
                    title={`${t(phase.kind)} · ${stepRange(phase.start, phase.end)}`}
                    onClick={() => onSelect?.(phase.records[0])}
                  >
                    {t(phase.kind)}
                  </button>
                ))}
              </div>
              <div className="rs-bar-columns">
                <span className="rs-threshold" />
                <span className="rs-chart-base" />
                {records.map((record, index) => {
                  const value = record.probability,
                    known = value != null && Number.isFinite(value);
                  const level = displayLevel(record),
                    step = firstStep + index;
                  const score = known ? Math.max(0, Math.min(1, value)) : 0;
                  const label = `${t(workKind(record))} · Step ${step} · ${factsFor(record, languageOf(t)).actionSummary} · ${t(assessment(record).kind)} · ${t("risk")} ${riskScore(value)}`;
                  return (
                    <div
                      className="rs-step-column"
                      key={record.recordId || record.callId}
                      data-step={step}
                      data-anomalous={level === "red"}
                    >
                      <button
                        className="rs-bar"
                        data-level={level}
                        data-known={known}
                        data-running={
                          active &&
                          record.executionStatus === "running" &&
                          level !== "red"
                        }
                        data-peak={record.recordId === peak?.recordId}
                        style={{
                          height: `${Math.max(known ? score * 100 : 4, 4)}%`,
                        }}
                        title={label}
                        aria-label={label}
                        onClick={() => onSelect?.(record)}
                      >
                        {record.recordId === peak?.recordId && (
                          <span className="rs-peak-label">
                            {riskScore(value)}
                          </span>
                        )}
                      </button>
                      {level === "red" && (
                        <span
                          className="rs-step-anomaly"
                          title={failureTitle(record, languageOf(t))}
                        >
                          !
                        </span>
                      )}
                      <span className="rs-step-label">
                        <span>Step</span>
                        <b>{step}</b>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="rs-chart-empty">{t("waiting")}</p>
          )}
        </div>
      </div>
      {visiblePhases.length > 0 && (
        <p className="rs-visible-work">
          {t("visibleWork")}：
          {[...new Set(visiblePhases.map((phase) => t(phase.kind)))].join(
            " · ",
          )}
        </p>
      )}
      {marked.length > 0 && (
        <div className="rs-marked-ranges" aria-label={t("markedRange")}>
          {marked.map((item) => (
            <button
              key={item.start}
              title={`${item.actionSummary} · ${alertCopy(item.records[0], languageOf(t))}`}
              onClick={() => onSelect?.(item.records[0])}
            >
              <b>!</b>
              <span>
                {item.label}
                <small>
                  {stepRange(item.start, item.end)} · {t(item.kind)}
                </small>
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="rs-chart-navigation">
        <button
          className="rs-chart-arrow"
          disabled={range.atStart}
          onClick={() => move(-1)}
          aria-label={t("previousSteps")}
        >
          ‹
        </button>
        <button
          className="rs-chart-arrow"
          disabled={range.atEnd}
          onClick={() => move(1)}
          aria-label={t("nextSteps")}
        >
          ›
        </button>
        <span className="rs-visible-steps">
          {records.length
            ? `Step ${firstStep + range.start}–${firstStep + range.end} / ${totalSteps}`
            : "Step —"}
        </span>
        <button
          className="rs-chart-latest"
          disabled={range.atEnd}
          onClick={latest}
        >
          {t("latestSteps")} →
        </button>
      </div>
    </div>
  );
}
