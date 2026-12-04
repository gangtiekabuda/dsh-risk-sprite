import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import type { RecordView } from "./monitor.js";
import { redactText } from "./redact.js";

/** Mask before serialization so quotes in redacted commands cannot break JSON. */
export function displayText(
  value: unknown,
  maxLength: number | null = 32000,
): string {
  const seen = new WeakSet<object>();
  const text =
    typeof value === "string"
      ? redactText(value)
      : (JSON.stringify(
          value,
          (key, v) => {
            if (
              /password|passwd|secret|token|authorization|api.?key|cookie/i.test(
                key,
              )
            )
              return "[REDACTED]";
            if (v && typeof v === "object") {
              if (seen.has(v)) return "[Circular]";
              seen.add(v);
            }
            return typeof v === "string" ? redactText(v) : v;
          },
          2,
        ) ?? "");
  return maxLength !== null && text.length > maxLength
    ? text.slice(0, maxLength) +
        `\n[… truncated at ${maxLength.toLocaleString("en-US")} characters]`
    : text;
}

/** Append-only local journal; each line is a complete revision of one action. */
export class HistoryJournal {
  constructor(readonly path: string) {
    mkdirSync(dirname(path), { recursive: true });
  }
  read(): Array<{ sessionId: string; record: RecordView }> {
    if (!existsSync(this.path)) return [];
    const records = new Map<
      string,
      { sessionId: string; record: RecordView }
    >();
    for (const line of readFileSync(this.path, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        const entry = JSON.parse(line);
        if (
          entry.schema !== 1 ||
          typeof entry.sessionId !== "string" ||
          typeof entry.record?.recordId !== "string" ||
          !Number.isFinite(entry.record.at)
        )
          continue;
        records.set(entry.record.recordId, entry);
      } catch {
        /* A process crash can leave an incomplete final line. */
      }
    }
    return [...records.values()];
  }
  append(sessionId: string, record: RecordView): void {
    // A leading newline separates a prior incomplete write after a crash.
    appendFileSync(
      this.path,
      "\n" + JSON.stringify({ schema: 1, sessionId, record }) + "\n",
      {
        mode: 0o600,
      },
    );
  }
}
