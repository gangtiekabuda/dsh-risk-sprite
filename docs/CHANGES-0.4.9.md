# 0.4.9 — Harness update compatibility

Older Blue Whale versions read `/risk-sprite/state` through browser HTTP. Harness `0.3.0-rc.3` desktop can run without a WebServer and provides an authenticated Connection RPC carrier instead. The old route then never registers, so the monitor cannot receive snapshots or expanded details.

This version exports a native `risk-sprite/state` Remote method through the existing Typert Gateway. The client uses `connection.rpc` when available and retains HTTP for legacy hosts. The native method requires the owner identity because a snapshot contains multiple chats. Failed or denied RPC calls do not fall back to HTTP; cancellation propagates through the selected carrier.

The existing `slots.inject` mounting interface remains supported by the new renderer. No replacement slot system is introduced. Tool observations preserve the original approval continuation, and the real history journal is not migrated or rewritten.

Install `dsh-risk-sprite-0.4.9.tgz`, enable Blue Whale, and fully restart Harness.
