import type { Context } from "@deepseek-ai/cordis";
import type { Monitor } from "./monitor.js";

/** Shared read semantics for the legacy HTTP route and the native Remote method. */
export function stateFor(monitor: Monitor, query: unknown) {
  if (
    query === null ||
    typeof query !== "object" ||
    Array.isArray(query) ||
    Object.keys(query).some((key) => key !== "session" && key !== "record")
  )
    throw new Error("invalid state query");
  const { session, record } = query as { session?: unknown; record?: unknown };
  if (record === undefined && session === undefined) return monitor.snapshot();
  if (
    typeof session !== "string" ||
    !session ||
    typeof record !== "string" ||
    !record
  )
    throw new Error("invalid detail query");
  const detail = monitor.detail(session, record);
  if (!detail) throw new Error("detail unavailable");
  return detail;
}

/** Load the new SDK only in hosts that provide the Typert Gateway. */
export async function registerNativeApi(ctx: Context, monitor: Monitor) {
  const packageName = "@deepseek-ai/dsh-typert-protocol";
  const { Remote, RemoteError, TypertRemoteService } = await import(
    packageName
  );
  class RiskSpriteRemote extends TypertRemoteService {
    constructor(scope: Context) {
      super(scope, "riskSprite", { namespace: "risk-sprite" });
    }

    @Remote("state")
    state(query: unknown, signal: AbortSignal) {
      // A snapshot contains multiple chats. Even an admitted collaborator must
      // not read it through a narrower session permission.
      if (this.ctx.invocation?.peer.principal.kind !== "owner")
        throw new RemoteError("remote-access/denied", "owner access required");
      signal.throwIfAborted();
      return stateFor(monitor, query);
    }
  }
  ctx.plugin(RiskSpriteRemote);
}
