import type { RecordView, Snapshot } from "./monitor.js";

export interface StateQuery {
  session?: string;
  record?: string;
}

export interface RpcConnection {
  rpc?: {
    call(
      channel: string,
      endpoint: string,
      payload: unknown,
      signal?: AbortSignal,
    ): Promise<
      { ok: true; value: unknown } | { ok: false; error: { message: string } }
    >;
  };
}

/** Use the host's authenticated carrier; a refused RPC never falls back to HTTP. */
export function createStateReader(
  connection?: RpcConnection,
  send: typeof fetch = fetch,
) {
  async function read(
    query: StateQuery,
    caller: AbortSignal,
  ): Promise<unknown> {
    const signal = AbortSignal.any([caller, AbortSignal.timeout(5000)]);
    signal.throwIfAborted();
    if (connection?.rpc) {
      const result = await connection.rpc.call(
        "/api",
        "risk-sprite/state",
        { args: { query } },
        signal,
      );
      signal.throwIfAborted();
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    }
    const response = await send(
      "/risk-sprite/state?" +
        new URLSearchParams(query as Record<string, string>),
      { credentials: "same-origin", cache: "no-store", signal },
    );
    signal.throwIfAborted();
    if (!response.ok) throw new Error("state unavailable");
    return response.json();
  }
  return {
    snapshot: (signal: AbortSignal) => read({}, signal) as Promise<Snapshot>,
    detail: (session: string, record: string, signal: AbortSignal) =>
      read({ session, record }, signal) as Promise<RecordView>,
  };
}
