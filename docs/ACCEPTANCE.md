# 0.4.9 acceptance results

Verified on December 16, 2026 with local Chrome, synthetic preview records, and the SDK packaged with the installed Harness `0.3.0-rc.3`.

- Strict TypeScript checking passed.
- All **35 Node tests** passed, including native RPC and legacy HTTP reads, cancellation, no fallback after denied RPC, masked details scoped to their own chat, and the existing language, history, risk, and replay regressions.
- Production server / client bundles and the self-contained English preview built successfully.
- All **17 browser checks** passed; no page script errors were observed. See [the browser result file](browser-0.4.9.json).
- All **8 actual SDK checks** passed with Cordis `4.2.1`, the official Harness package resolver, the production plugin, and the native Typert Gateway. See [the compatibility result file](compatibility-0.4.9.json).

## Native compatibility

The official resolver selects the optional native protocol peer from the packaged SDK. The production plugin registers its Remote service in an isolated context without a WebServer. Owner reads, completed tool observations, the unchanged approval continuation, masked details, cross-chat rejection, cancellation, non-owner rejection, and endpoint removal on unload all passed.

The production browser bundle also passes with legacy HTTP explicitly unavailable: snapshots and expanded details use RPC, switching chats clears old details, and a refused RPC marks the monitor disconnected without fallback. Later successful RPC reads restore the connection.

## Browser behavior

English is the default across the ring, chart, history, anomaly cards, error explanations, subagent labels, full details, and trajectory badges. Both languages can be selected in settings and survive reloads. The production client uses English even when its host supplies Chinese translations; Chinese user titles, paths, goals, and results remain unchanged.

Current-chat following, background isolation, manual-history expiration, empty-chat waiting, first-call arrival, title renaming, and no-selected-chat states passed. Switching chats while child details were loading cleared the old view and the server observed one cancelled request.

Happy, sad, and puzzled expressions remain aligned with the observed step color. Source deletion conflicting with an English preservation request displays the target and an English warning. A 3,500-step replay remains navigable, wraps at the ends, and preserves earlier positions when records are appended.

At 360×780 the panel fits the viewport and the fixed tabs remain accessible after scrolling. Character size, minimized mode, hidden display, and sidebar restoration remain usable and persistent.

## Scope

No live Harness installation was changed, no real journal was rewritten, and no model training was performed. Browser results verify the controlled host contract and simulated UI, not an end-to-end installation in the user's active desktop session.

Release packaging additionally checks that model weights and all five original videos / three extracted poses match the previous release and the asset manifest. Historical acceptance notes are preserved in [ACCEPTANCE.zh-CN.md](ACCEPTANCE.zh-CN.md).
