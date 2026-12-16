import type { Context } from "@deepseek-ai/cordis";
import type {} from "@deepseek-ai/dsh-tools";
import type {} from "@deepseek-ai/dsh-host-webserver";
import type {} from "@deepseek-ai/dsh-client-connection";
import { readFileSync } from "node:fs";
import {
  Monitor,
  observedOutcome,
  executionDetails,
  type Options,
} from "./monitor.js";
import { HistoryJournal } from "./history.js";
import { join } from "node:path";
import { validateModel, canonical } from "./neural.js";
import { registerNativeApi } from "./native-api.js";
export const name = "risk-sprite";
export const inject = ["tools", "profileContext"];
export interface Config extends Partial<Options> {
  historyPath?: string;
}
export function apply(ctx: Context, config: Config = {}): void {
  const options: Options = {
    maxSessions: config.maxSessions ?? 0,
    maxRecords: config.maxRecords ?? 0,
    staleAfterMs: config.staleAfterMs ?? 30000,
  };
  for (const [key, value] of Object.entries(options))
    if (
      !Number.isInteger(value) ||
      value < (key === "staleAfterMs" ? 1 : 0) ||
      value > (key === "staleAfterMs" ? 3600000 : 1000000)
    )
      throw new Error(`Invalid ${key}`);
  const model = validateModel(
    JSON.parse(
      readFileSync(
        new URL("../models/neural/neural-model.json", import.meta.url),
        "utf8",
      ),
    ),
  );
  const profile = (ctx as unknown as { profileContext?: { dir: string } })
    .profileContext;
  const historyPath =
    config.historyPath ??
    (profile
      ? join(profile.dir, "risk-sprite", "history-v1.jsonl")
      : undefined);
  let journal: HistoryJournal | undefined;
  if (historyPath) {
    try {
      journal = new HistoryJournal(historyPath);
    } catch (error) {
      ctx.logger.warn("risk-sprite: local history unavailable", error);
    }
  }
  const monitor = new Monitor(model, options, journal);
  ctx.effect(() => () => monitor.clear(), "risk-sprite: memory cleanup");
  ctx.on("session/created", (session) => {
    monitor.setSession(session.id, session.header);
  });
  ctx.on("session/event", (session, event) => {
    if (event.type !== "user/message" || event.data.source?.kind !== "user")
      return;
    const content = event.data.content;
    const text =
      typeof content === "string"
        ? content
        : content
            .filter((block) => block.type === "text")
            .map((block) => block.text)
            .join("\n");
    monitor.setTask(session.id, text);
  });
  ctx.on("session/disposed", (session) => monitor.disposeSession(session.id));
  ctx.on("tools/pre-execute", async (exec, next) => {
    // A monitoring failure must never deny or bypass the normal approval chain.
    try {
      monitor.before(exec);
    } catch (error) {
      ctx.logger.warn("risk-sprite: prediction unavailable", error);
    }
    return next();
  });
  ctx.on("tools/result", (exec, result) => {
    try {
      monitor.after(
        exec.callId,
        observedOutcome(result),
        exec.agent?.id,
        canonical(result.isError ? result.error : result.value).slice(0, 4000),
        executionDetails(result),
      );
    } catch (error) {
      ctx.logger.warn("risk-sprite: result unavailable", error);
    }
  });
  // Gateway discovery and authentication are owned by Harness. Do not replace
  // its shared /api interceptor or create an unauthenticated IPC channel.
  ctx.inject(["typertGateway"], (scope) => registerNativeApi(scope, monitor));
  ctx.inject(["webServer", "connection"], (scope) => {
    scope.effect(
      () =>
        scope.webServer.register({
          kind: "exact",
          path: "/risk-sprite/state",
          handler: (req, res) => {
            const connection = scope.connection as unknown as {
              requestRejection?: (request: typeof req) => number | undefined;
              admit?: (
                request: typeof req,
              ) =>
                | { rejection: number }
                | { peer: { principal: { kind: string } } };
            };
            const admission = connection.admit?.(req);
            const rejected = admission
              ? "rejection" in admission
                ? admission.rejection
                : admission.peer.principal.kind === "owner"
                  ? undefined
                  : 403
              : connection.requestRejection
                ? connection.requestRejection(req)
                : 403;
            if (rejected !== undefined) {
              res.writeHead(rejected).end();
              return;
            }
            if (req.method !== "GET") {
              res.writeHead(405, { allow: "GET" }).end();
              return;
            }
            const url = new URL(
              req.url ?? "/risk-sprite/state",
              "http://localhost",
            );
            const recordId = url.searchParams.get("record");
            const body = recordId
              ? monitor.detail(url.searchParams.get("session") ?? "", recordId)
              : monitor.snapshot();
            if (!body) {
              res.writeHead(404).end();
              return;
            }
            res
              .writeHead(200, {
                "content-type": "application/json; charset=utf-8",
                "cache-control": "no-store",
                "x-content-type-options": "nosniff",
              })
              .end(JSON.stringify(body));
          },
        }),
      "risk-sprite: authenticated state route",
    );
  });
}
