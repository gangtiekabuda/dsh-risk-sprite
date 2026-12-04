import type {
  HostObservable,
  StandardSourceBinding,
} from "@deepseek-ai/dsh-client-ui-slots";
import { defaultSession, type SessionView } from "./work-phases.js";

/** Project the native selected-chat binding to a stable primitive snapshot. */
export function currentChatSource(
  source: HostObservable<Pick<StandardSourceBinding, "key">>,
): HostObservable<string | null> {
  return {
    getSnapshot: () => {
      const key = source.getSnapshot().key;
      return typeof key === "string" && key.length > 0 ? key : null;
    },
    subscribe: (listener) => source.subscribe(listener),
  };
}

export interface ManualChatSelection {
  /** A manual selection expires when the user switches the native chat. */
  currentChatId: string | null | undefined;
  sessionId: string;
}

export function monitoredChat(
  sessions: SessionView[],
  currentChatId: string | null | undefined,
  manual: ManualChatSelection | null,
) {
  const override =
    manual?.currentChatId === currentChatId
      ? sessions.find((session) => session.id === manual?.sessionId)
      : undefined;
  const following = currentChatId !== undefined && !override;
  const session =
    override ??
    (currentChatId === undefined
      ? defaultSession(sessions)
      : sessions.find((session) => session.id === currentChatId));
  // Keep the selected native identity even before its first monitored call.
  // Never fall back to another chat while the native binding is present.
  return {
    session,
    sessionId: session?.id ?? (following ? (currentChatId ?? "") : ""),
    following,
    selected: override?.id ?? "",
  };
}
