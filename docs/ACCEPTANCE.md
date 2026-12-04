# 0.4.8 acceptance results

Verified on December 4, 2026 with local Chrome, synthetic preview records, and a controlled native Harness adapter fixture.

- Strict TypeScript checking passed.
- All **30 Node tests** passed, including English generated copy, English intent constraints, masked full / brief records, legacy recovery without rewriting history, unavailable historical arguments, original user text, and background-job origin summaries.
- Production server / client bundles and the self-contained English preview built successfully.
- All **14 browser checks** passed with the Blue Whale / 蓝鲸鱼 names; no page script errors were observed. See [the browser result file](browser-0.4.8.json).

## Browser behavior

English is the default across the ring, chart, history, anomaly cards, error explanations, subagent labels, full details, and trajectory badges. Both languages can be selected in settings and survive reloads. The production client uses English even when its host supplies Chinese translations; Chinese user titles, paths, goals, and results remain unchanged.

Current-chat following, background isolation, manual-history expiration, empty-chat waiting, first-call arrival, title renaming, and no-selected-chat states passed. Switching chats while child details were loading cleared the old view and the server observed one cancelled request.

Happy, sad, and puzzled expressions remain aligned with the observed step color. Source deletion conflicting with an English preservation request displays the target and an English warning. A 3,500-step replay remains navigable, wraps at the ends, and preserves earlier positions when records are appended.

At 360×780 the panel fits the viewport and the fixed tabs remain accessible after scrolling. Character size, minimized mode, hidden display, and sidebar restoration remain usable and persistent.

## Scope

No live Harness installation was changed, no real journal was rewritten, and no model training was performed. Browser results verify the controlled host contract and simulated UI, not an end-to-end installation in the user's active desktop session.

Release packaging additionally checks that model weights and all five original videos / three extracted poses match the previous release and the asset manifest. Historical acceptance notes are preserved in [ACCEPTANCE.zh-CN.md](ACCEPTANCE.zh-CN.md).
