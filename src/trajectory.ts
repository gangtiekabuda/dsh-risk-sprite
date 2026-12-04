import type { Snapshot, RecordView } from "./monitor.js";
import { displayLanguage } from "./display-preferences.js";
import {
  callIdFromRowKey,
  displayLevel,
  riskScore,
  factsFor,
} from "./risk-display.js";

/** Compatibility adapter for the verified alpha.3 DOM contract. No content guessing. */
export function decorateTrajectory(read: () => Snapshot | null): () => void {
  let queued = false,
    disposed = false;
  const originals = new Map<
    HTMLElement,
    { level: string | null; score: string | null; title: string | null }
  >();
  const clear = (row: HTMLElement) => {
    const old = originals.get(row);
    if (!old) return;
    for (const [key, value] of [
      ["data-rs-risk", old.level],
      ["data-rs-score", old.score],
      ["data-rs-title", old.title],
    ] as const) {
      if (value == null) row.removeAttribute(key);
      else row.setAttribute(key, value);
    }
    originals.delete(row);
    row.querySelector("[data-rs-badge]")?.remove();
  };
  const update = () => {
    queued = false;
    if (disposed) return;
    const calls = new Map<string, RecordView>();
    const ambiguous = new Set<string>();
    for (const session of read()?.sessions ?? []) {
      for (const record of session.records) {
        if (
          calls.has(record.callId) &&
          calls.get(record.callId)?.agentId !== record.agentId
        )
          ambiguous.add(record.callId);
        calls.set(record.callId, record);
      }
    }
    const visible = new Set<HTMLElement>();
    for (const row of document.querySelectorAll<HTMLElement>(
      "tr[data-trajectory-row-key]",
    )) {
      visible.add(row);
      const id = callIdFromRowKey(row.dataset.trajectoryRowKey ?? "");
      const record = id && !ambiguous.has(id) ? calls.get(id) : undefined;
      if (!record || row.dataset.collapsedSummary) {
        clear(row);
        continue;
      }
      if (!originals.has(row))
        originals.set(row, {
          level: row.getAttribute("data-rs-risk"),
          score: row.getAttribute("data-rs-score"),
          title: row.getAttribute("data-rs-title"),
        });
      const attrs = {
        "data-rs-risk": displayLevel(record),
        "data-rs-score": riskScore(record.probability),
        "data-rs-title": factsFor(record, displayLanguage()).actionSummary,
      };
      for (const [key, value] of Object.entries(attrs))
        if (row.getAttribute(key) !== value) row.setAttribute(key, value);
      const cell = row.querySelector("td:last-child");
      if (cell) {
        let badge = cell.querySelector<HTMLElement>("[data-rs-badge]");
        if (!badge) {
          badge = document.createElement("span");
          badge.dataset.rsBadge = "";
          badge.className = "rs-native-badge";
          cell.append(badge);
        }
        const score = riskScore(record.probability);
        if (badge.textContent !== score) badge.textContent = score;
        const title = `${displayLanguage() === "en" ? "Risk score" : "风险分"} ${score} / 100 · ${factsFor(record, displayLanguage()).actionSummary}`;
        if (badge.title !== title) badge.title = title;
      }
    }
    for (const row of originals.keys()) if (!visible.has(row)) clear(row);
  };
  const schedule = () => {
    if (!queued && !disposed) {
      queued = true;
      queueMicrotask(update);
    }
  };
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-trajectory-row-key"],
  });
  const timer = setInterval(schedule, 1000);
  schedule();
  return () => {
    disposed = true;
    observer.disconnect();
    clearInterval(timer);
    for (const row of originals.keys()) clear(row);
  };
}
