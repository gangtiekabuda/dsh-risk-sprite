import type { SessionSummary } from "@deepseek-ai/dsh-api-session-controller/client";
import type { SessionView } from "./work-phases.js";
import { redactText } from "./redact.js";
import type { Language } from "./locales.js";
import { factsFor } from "./risk-display.js";

export type ChatTitle = Pick<SessionSummary, "title" | "displayTitle">;
export type ChatTitles = Readonly<Record<string, ChatTitle | undefined>>;
const clean = (text: string | undefined) =>
  redactText(text ?? "")
    .replace(/[\s\u0000-\u001f]+/g, " ")
    .trim();

/** Actual chat titles and recorded user text, never an opaque ID fallback. */
export function sessionText(
  session: SessionView | undefined,
  native: ChatTitle | undefined,
  fallback: string,
  id = session?.id,
  language: Language = "zh",
): string {
  const candidates = [
    native?.title,
    session?.parentSessionId ? session.agentLabel : undefined,
    session?.records.find((record) => clean(record.taskGoal))?.taskGoal,
    session?.task,
    session?.agentLabel,
    session?.records.find((record) => clean(record.actionLabel)) &&
      factsFor(
        session.records.find((record) => clean(record.actionLabel)),
        language,
      ).actionLabel,
    native?.displayTitle,
  ];
  return candidates.map(clean).find((text) => text && text !== id) || fallback;
}

export function shortSessionText(text: string, length = 38): string {
  const chars = Array.from(text);
  return chars.length > length ? chars.slice(0, length).join("") + "…" : text;
}

export function sessionChoices(
  sessions: SessionView[],
  titles: ChatTitles | undefined,
  subagent: string,
  unnamed: string,
  language: Language = "zh",
) {
  const choices = sessions.map((session) => {
    const text = sessionText(
      session,
      titles?.[session.id],
      unnamed,
      session.id,
      language,
    );
    return {
      id: session.id,
      text,
      label: `${session.parentSessionId ? `${subagent} · ` : ""}${shortSessionText(text)}`,
    };
  });
  const totals = new Map<string, number>(),
    seen = new Map<string, number>();
  for (const choice of choices)
    totals.set(choice.label, (totals.get(choice.label) ?? 0) + 1);
  return choices.map((choice) => {
    const ordinal = (seen.get(choice.label) ?? 0) + 1;
    seen.set(choice.label, ordinal);
    return {
      ...choice,
      label:
        (totals.get(choice.label) ?? 0) > 1
          ? `${choice.label} · ${ordinal}`
          : choice.label,
    };
  });
}
