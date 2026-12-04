import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RecordView } from "./monitor.js";
import type { Translator } from "./client.js";
import { languageOf } from "./locales.js";
import { Whale } from "./whale.js";
import {
  alertCopy,
  assessment,
  displayLevel,
  factsFor,
  failureTitle,
} from "./risk-display.js";
import { stepRange, workPhases } from "./work-phases.js";
import { angleDelta, ringWindow, wrapPosition } from "./ring-navigation.js";

export interface OrbitException {
  id: string;
  sessionId: string;
  label: string;
  meta: string;
  record: RecordView;
  child: boolean;
  count: number;
}
const point = (angle: number, radius: number) => ({
  x: 182 + Math.cos((angle * Math.PI) / 180) * radius,
  y: 168 + Math.sin((angle * Math.PI) / 180) * radius,
});
export function StepRing({
  records,
  total,
  sessionId,
  moving,
  exception,
  onInteract,
  onSelect,
  t,
}: {
  records: RecordView[];
  total: number;
  sessionId: string;
  moving: boolean;
  exception?: OrbitException;
  onInteract: () => void;
  onSelect: (record: RecordView, sessionId: string) => void;
  t: Translator;
}) {
  const count = records.length,
    first = Math.max(1, total - count + 1);
  const [position, setPosition] = useState(Math.max(0, count - 1)),
    [hovered, setHovered] = useState(false),
    [dragging, setDragging] = useState(false);
  const svg = useRef<SVGSVGElement>(null),
    positionRef = useRef(position),
    anchor = useRef(records.at(-1)?.recordId),
    follow = useRef(true),
    frame = useRef(0),
    drag = useRef<{
      id: number;
      angle: number;
      distance: number;
      index: number;
    } | null>(null);
  const activeIndex = wrapPosition(Math.round(position), count),
    current = records[activeIndex],
    step = first + activeIndex,
    visible = ringWindow(count, position),
    spacing = 360 / Math.min(count || 1, 21);
  const currentLevel = current ? displayLevel(current) : "unknown",
    expression =
      currentLevel === "green"
        ? "happy"
        : currentLevel === "red"
          ? "sad"
          : currentLevel === "amber"
            ? "puzzled"
            : "unknown";
  const phases = useMemo(() => workPhases(records, total), [records, total]),
    phase = phases.find((item) => item.start <= step && item.end >= step);
  const select = (next: number) => {
    const normalized = wrapPosition(next, count),
      index = wrapPosition(Math.round(normalized), count);
    positionRef.current = normalized;
    anchor.current = records[index]?.recordId;
    follow.current = index === count - 1;
    setPosition(normalized);
  };
  const interact = (next?: number) => {
    cancelAnimationFrame(frame.current);
    onInteract();
    if (next !== undefined) select(next);
  };
  useLayoutEffect(() => {
    const index = records.findIndex(
      (record) => record.recordId === anchor.current,
    );
    select(follow.current ? count - 1 : Math.max(0, index));
  }, [count, records[0]?.recordId]);
  useEffect(() => {
    if (exception && !exception.child) {
      const index = records.findIndex(
        (record) => record.recordId === exception.record.recordId,
      );
      if (index >= 0) select(index);
    }
  }, [exception?.id]);
  useEffect(() => {
    if (!moving || hovered || dragging || exception || count < 2) return;
    const timer = setInterval(() => {
      const start = positionRef.current;
      let began = 0,
        last = 0;
      const advance = (time: number) => {
        began ||= time;
        const progress = Math.min(1, (time - began) / 600);
        if (time - last >= 40 || progress === 1) {
          select(start + progress);
          last = time;
        }
        if (progress < 1) frame.current = requestAnimationFrame(advance);
      };
      frame.current = requestAnimationFrame(advance);
    }, 1800);
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(frame.current);
    };
  }, [moving, hovered, dragging, exception?.id, count, records[0]?.recordId]);
  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      const delta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      if (!delta || !count) return;
      event.preventDefault();
      event.stopPropagation();
      interact(positionRef.current + Math.max(-8, Math.min(8, delta / 60)));
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [count, onInteract]);
  const coordinates = (x: number, y: number) => {
    const box = svg.current!.getBoundingClientRect(),
      scale = box.width / 460,
      dx = (x - box.left) / scale - 182,
      dy = (y - box.top) / scale - 168;
    return {
      angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      radius: Math.hypot(dx, dy),
    };
  };
  const activeRecord = exception?.child ? exception.record : current,
    label = activeRecord
      ? displayLevel(activeRecord) === "red"
        ? failureTitle(activeRecord, languageOf(t))
        : factsFor(activeRecord, languageOf(t)).actionLabel
      : t("waiting"),
    meta = exception?.child
      ? exception.meta
      : `${stepRange(step, step)} · ${t(activeRecord ? assessment(activeRecord).kind : "unassessed")}`,
    titleParts = label.match(/^(.*?)(没成功|没通过|失败| — failed)$/),
    level = activeRecord ? displayLevel(activeRecord) : "unknown";
  const openCurrent = () =>
    activeRecord &&
    onSelect(activeRecord, exception?.child ? exception.sessionId : sessionId);
  return (
    <>
      <div
        className="rs-orbit rs-continuous-orbit"
        data-moving={moving && !hovered && !exception}
        data-dragging={dragging}
        data-step={step}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <svg
          ref={svg}
          className="rs-orbit-dial rs-step-ring"
          viewBox="0 0 460 336"
          role="slider"
          tabIndex={0}
          aria-label={t("dialCalls")}
          aria-valuemin={first}
          aria-valuemax={Math.max(first, total)}
          aria-valuenow={step}
          aria-valuetext={`Step ${step} · ${label}`}
          aria-disabled={!count}
          onFocus={() => setHovered(true)}
          onBlur={() => setHovered(false)}
          onKeyDown={(event) => {
            let next: number | undefined;
            if (event.key === "ArrowRight" || event.key === "ArrowUp")
              next = activeIndex + 1;
            if (event.key === "ArrowLeft" || event.key === "ArrowDown")
              next = activeIndex - 1;
            if (event.key === "Home") next = 0;
            if (event.key === "End") next = count - 1;
            if (event.key === "PageDown") next = activeIndex + 20;
            if (event.key === "PageUp") next = activeIndex - 20;
            if (event.key === "Enter") {
              event.preventDefault();
              openCurrent();
              return;
            }
            if (next !== undefined) {
              event.preventDefault();
              interact(next);
            }
          }}
          onPointerDown={(event) => {
            if (event.button !== 0 || !count) return;
            const p = coordinates(event.clientX, event.clientY);
            if (p.radius < 101 || p.radius > 164) return;
            event.preventDefault();
            interact();
            const target = (event.target as Element).closest("[data-index]"),
              index = target
                ? Number(target.getAttribute("data-index"))
                : wrapPosition(
                    Math.round(
                      positionRef.current + angleDelta(p.angle, -90) / spacing,
                    ),
                    count,
                  );
            drag.current = {
              id: event.pointerId,
              angle: p.angle,
              distance: 0,
              index,
            };
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(true);
          }}
          onPointerMove={(event) => {
            const gesture = drag.current;
            if (!gesture || event.pointerId !== gesture.id) return;
            const p = coordinates(event.clientX, event.clientY),
              delta = angleDelta(p.angle, gesture.angle);
            gesture.distance += Math.abs(delta);
            gesture.angle = p.angle;
            select(positionRef.current - delta / spacing);
          }}
          onPointerUp={(event) => {
            const gesture = drag.current;
            if (!gesture || gesture.id !== event.pointerId) return;
            select(
              gesture.distance < 3
                ? gesture.index
                : Math.round(positionRef.current),
            );
            drag.current = null;
            setDragging(false);
            event.currentTarget.releasePointerCapture(event.pointerId);
          }}
          onPointerCancel={() => {
            drag.current = null;
            setDragging(false);
            select(Math.round(positionRef.current));
          }}
          onLostPointerCapture={() => {
            drag.current = null;
            setDragging(false);
          }}
        >
          <g className="rs-dial-scales" aria-hidden="true">
            {[66, 78, 88, 101, 141, 151].map((radius) => (
              <circle key={radius} cx="182" cy="168" r={radius} />
            ))}
            {Array.from({ length: 120 }, (_, index) => {
              const a = point(index * 3, index % 10 === 0 ? 142 : 147),
                b = point(index * 3, 151);
              return (
                <line
                  key={index}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  data-major={index % 10 === 0}
                />
              );
            })}
          </g>
          <circle className="rs-ring-band" cx="182" cy="168" r="122" />
          <circle className="rs-ring-edge" cx="182" cy="168" r="109" />
          <circle className="rs-ring-edge" cx="182" cy="168" r="135" />
          <g className="rs-ring-calls">
            {visible.map((item) => {
              const record = records[item.index],
                number = first + item.index,
                selected = item.index === activeIndex,
                recordLevel = displayLevel(record),
                p = point(item.angle, 123),
                text = point(item.angle, 158),
                a = point(item.angle, selected ? 108 : 115),
                b = point(item.angle, 133);
              return (
                <g
                  className="rs-ring-call"
                  key={record.recordId}
                  data-index={item.index}
                  data-step={number}
                  data-level={recordLevel}
                  data-selected={selected}
                >
                  <title>{`Step ${number} · ${recordLevel === "red" ? failureTitle(record, languageOf(t)) : factsFor(record, languageOf(t)).actionLabel}`}</title>
                  <circle
                    className="rs-ring-call-hit"
                    cx={p.x}
                    cy={p.y}
                    r="13"
                  />
                  <path
                    className="rs-ring-color-trace"
                    d={(() => {
                      const start = point(item.angle - spacing * 0.35, 122),
                        end = point(item.angle + spacing * 0.35, 122);
                      return `M ${start.x} ${start.y} A 122 122 0 0 1 ${end.x} ${end.y}`;
                    })()}
                  />
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                  {recordLevel === "red" && (
                    <circle
                      className="rs-ring-error-dot"
                      cx={p.x}
                      cy={p.y}
                      r="4"
                    />
                  )}
                  <text x={text.x} y={text.y}>
                    {number}
                  </text>
                </g>
              );
            })}
          </g>
          <path
            className="rs-ring-pointer"
            d="M 178 22 L 186 22 L 182 31 Z"
            aria-hidden="true"
          />
          <text
            className="rs-ring-pointer-label"
            x="182"
            y="12"
            aria-hidden="true"
          >
            STEP
          </text>
          {activeRecord && (
            <g
              className="rs-dial-threads"
              data-level={level}
              aria-hidden="true"
            >
              {Array.from({ length: 7 }, (_, index) => (
                <path
                  key={index}
                  d={`M ${195 + index * 2} 51 C ${316 + index * 2} 53, ${306 + index * 2} ${110 + index * 3}, 352 ${110 + index * 3}`}
                />
              ))}
              <circle cx="352" cy="118" r="3" />
            </g>
          )}
        </svg>
        <div
          className="rs-orbit-center"
          data-level={currentLevel}
          data-expression={expression}
        >
          <Whale expression={expression} motion={false} />
          <span className="rs-orbit-expression">
            {t(
              expression === "happy"
                ? "moodHappy"
                : expression === "sad"
                  ? "moodSad"
                  : expression === "puzzled"
                    ? "moodPuzzled"
                    : "unassessed",
            )}
          </span>
          <b>{count ? `Step ${step}` : t("petName")}</b>
          <small>
            {total} {t("sessionCalls")}
          </small>
        </div>
        {activeRecord && (
          <button
            className="rs-orbit-pulled"
            data-level={level}
            onClick={openCurrent}
            title={
              displayLevel(activeRecord) === "red"
                ? alertCopy(activeRecord, languageOf(t))
                : factsFor(activeRecord, languageOf(t)).actionSummary
            }
          >
            <span>{t(exception?.child ? "subagent" : "ringCurrent")} ↗</span>
            <b>
              {titleParts ? (
                <>
                  {titleParts[1]}
                  <span className="rs-copy-outcome">{titleParts[2]}</span>
                </>
              ) : (
                label
              )}
            </b>
            {factsFor(activeRecord, languageOf(t)).operationPreview && (
              <code
                className="rs-operation-preview"
                title={factsFor(activeRecord, languageOf(t)).operationPreview}
              >
                {factsFor(activeRecord, languageOf(t)).operationPreview}
              </code>
            )}
            <small>{meta}</small>
          </button>
        )}
        {!count && <p className="rs-orbit-empty">{t("waiting")}</p>}
      </div>
      <div className="rs-ring-navigation">
        <button
          disabled={!count}
          onClick={() => interact(activeIndex - 1)}
          aria-label={t("previousSteps")}
        >
          ‹
        </button>
        <div>
          <b>
            {t("ringCurrent")} · Step {count ? step : "—"} / {total}
          </b>
          <small>
            {phase
              ? `${t(phase.kind)} · ${stepRange(phase.start, phase.end)}`
              : t("waiting")}
          </small>
        </div>
        <button
          disabled={!count}
          onClick={() => interact(activeIndex + 1)}
          aria-label={t("nextSteps")}
        >
          ›
        </button>
        <button
          disabled={!count || activeIndex === count - 1}
          className="rs-ring-latest"
          onClick={() => interact(count - 1)}
        >
          {t("latestSteps")} ↗
        </button>
      </div>
      <div className="rs-ring-progress">
        <span>{count ? first : "—"}</span>
        <input
          className="rs-ring-range"
          type="range"
          min={first}
          max={Math.max(first, total)}
          step="1"
          disabled={!count}
          value={step}
          aria-label={t("ringProgress")}
          onChange={(event) => interact(Number(event.target.value) - first)}
        />
        <span>{count ? total : "—"}</span>
        <label>
          {t("ringJump")}
          <input
            className="rs-ring-number"
            key={`${sessionId}/${step}`}
            type="number"
            min={first}
            max={Math.max(first, total)}
            defaultValue={count ? step : ""}
            disabled={!count}
            aria-label={t("ringJump")}
            onFocus={() => interact()}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              const value = Number(event.currentTarget.value);
              if (Number.isInteger(value) && value >= first && value <= total)
                interact(value - first);
            }}
          />
        </label>
      </div>
      {current && (
        <button
          className="rs-ring-selected"
          data-level={displayLevel(current)}
          onClick={() => onSelect(current, sessionId)}
        >
          <b>
            {displayLevel(current) === "red"
              ? failureTitle(current, languageOf(t))
              : factsFor(current, languageOf(t)).actionLabel}
          </b>
          {factsFor(current, languageOf(t)).operationPreview && (
            <code
              className="rs-operation-preview"
              title={factsFor(current, languageOf(t)).operationPreview}
            >
              {factsFor(current, languageOf(t)).operationPreview}
            </code>
          )}
          <small>
            Step {step} · {t("seeCall")} ↗
          </small>
        </button>
      )}
    </>
  );
}
