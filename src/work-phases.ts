import type { RecordView, Snapshot } from "./monitor.js";
import type { Language } from "./locales.js";
import {
  assessment,
  displayLevel,
  factsFor,
  failureTitle,
} from "./risk-display.js";

export type WorkKind =
  | "inspectProject"
  | "inspectBuild"
  | "inspectSource"
  | "cleanup"
  | "changeFiles"
  | "repositoryChange"
  | "verifyChecks"
  | "verifyResult"
  | "researchWeb"
  | "delegateWork"
  | "runTools";
export interface WorkPhase {
  id: string;
  kind: WorkKind;
  start: number;
  end: number;
  records: RecordView[];
  anomalies: number;
}
/** Summaries describe tool syntax and target scope. They do not infer task completion. */
export function workKind(record: RecordView): WorkKind {
  const facts = factsFor(record),
    text = facts.actionSummary;
  if (facts.actionKind === "delete") return "cleanup";
  if (facts.actionKind === "publish") return "repositoryChange";
  if (facts.actionKind === "write") return "changeFiles";
  if (
    facts.actionKind === "test" ||
    (/\b(?:pytest|vitest|jest|tsc|test|check|typecheck|lint|build)\b/i.test(
      text,
    ) &&
      /\b(?:npm|pnpm|node|python|npx)\b/i.test(text))
  )
    return "verifyChecks";
  if (facts.actionKind === "network") return "researchWeb";
  if (/spawn_agent|task.*agent|delegate/i.test(record.tool))
    return "delegateWork";
  if (facts.actionKind === "read") {
    if (/\bgit\s+(?:status|diff)\b/i.test(text)) return "verifyResult";
    if (
      /(?:^|[\\/\s.])(?:dist|build|tmp|temp|cache)(?:[\\/\s."'*]|$)/i.test(text)
    )
      return "inspectBuild";
    if (/(?:^|[\\/\s.])src(?:[\\/\s."'*]|$)/i.test(text))
      return "inspectSource";
    return "inspectProject";
  }
  return "runTools";
}
export function workPhases(
  records: RecordView[],
  total = records.length,
): WorkPhase[] {
  const first = Math.max(1, total - records.length + 1),
    phases: WorkPhase[] = [];
  records.forEach((record, index) => {
    const kind = workKind(record),
      step = first + index;
    let phase = phases.at(-1);
    if (!phase || phase.kind !== kind) {
      phase = {
        id: record.recordId,
        kind,
        start: step,
        end: step,
        records: [],
        anomalies: 0,
      };
      phases.push(phase);
    }
    phase.end = step;
    phase.records.push(record);
    if (displayLevel(record) === "red") phase.anomalies++;
  });
  return phases;
}
export interface AbnormalRange {
  start: number;
  end: number;
  kind: "executionError" | "goalConflict";
  label: string;
  actionSummary: string;
  records: RecordView[];
}
export function abnormalRanges(
  records: RecordView[],
  total = records.length,
  language: Language = "zh",
): AbnormalRange[] {
  const first = Math.max(1, total - records.length + 1),
    ranges: AbnormalRange[] = [];
  records.forEach((record, index) => {
    const { level, kind } = assessment(record);
    if (
      level !== "red" ||
      (kind !== "executionError" && kind !== "goalConflict")
    )
      return;
    const step = first + index,
      label = failureTitle(record, language),
      actionSummary = factsFor(record, language).actionSummary,
      last = ranges.at(-1);
    if (
      last &&
      last.end === step - 1 &&
      last.kind === kind &&
      last.label === label &&
      last.actionSummary === actionSummary
    ) {
      last.end = step;
      last.records.push(record);
    } else
      ranges.push({
        start: step,
        end: step,
        kind,
        label,
        actionSummary,
        records: [record],
      });
  });
  return ranges;
}
export type SessionView = Snapshot["sessions"][number];
export function sessionFamily(
  root: SessionView,
  sessions: SessionView[],
): SessionView[] {
  const family = [root],
    included = new Set([root.id]);
  for (let index = 0; index < family.length; index++)
    for (const session of sessions)
      if (
        session.parentSessionId === family[index].id &&
        !included.has(session.id)
      ) {
        included.add(session.id);
        family.push(session);
      }
  return family;
}
export function defaultSession(
  sessions: SessionView[],
): SessionView | undefined {
  return (
    sessions.filter((session) => !session.parentSessionId).at(-1) ??
    sessions.at(-1)
  );
}
export function stepRange(start: number, end: number): string {
  return start === end ? `Step ${start}` : `Step ${start}–${end}`;
}
