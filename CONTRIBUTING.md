# Contributing

Thank you for helping improve Blue Whale. Open an issue or pull request at <https://github.com/gangtiekabuda/dsh-risk-sprite>.

## Development

Use Node.js 24+ and pnpm. Install from the committed lockfile:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm run check
pnpm run demo:build
pnpm run preview
```

`check` runs TypeScript checking, the Node test suite, and production builds. The preview is available at <http://127.0.0.1:4173>. The generated standalone HTML is in the parent directory.

## Source map

| Area                                       | Files                                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| Host events, authenticated state endpoint  | `src/index.ts`                                                                       |
| Before-action scoring and observed results | `src/monitor.ts`, `src/neural.ts`                                                    |
| Journal and credential masking             | `src/history.ts`, `src/redact.ts`                                                    |
| Current chat and readable session names    | `src/chat-follow.ts`, `src/session-label.ts`                                         |
| Action labels, explicit conflicts, colors  | `src/risk-display.ts`, `src/work-phases.ts`                                          |
| Panel, ring, chart, subagents              | `src/client.tsx`, `src/step-ring.tsx`, `src/risk-chart.tsx`, `src/session-orbit.tsx` |
| Language and persistent display settings   | `src/locales.ts`, `src/display-preferences.ts`, `src/display-settings.tsx`           |
| Native trajectory badges                   | `src/trajectory.ts`                                                                  |
| Original asset provenance                  | `src/mascot/sources.json`                                                            |
| Automated checks                           | `tests/risk.test.ts`, `scripts/test.mjs`                                             |

## Required behavior

Keep the before-action model output separate from observed outcomes. Never label a high estimate as a proven failure, count a denied call as an error, or bypass Harness approvals.

Show actual recorded operations and allow full details to expand. Mask sensitive values before serialization. Do not introduce placeholder summaries for inputs that are available, and do not claim to recover previously discarded archive contents.

Follow the native selected chat, including while minimized or hidden. Background updates must not change the selected view. Preserve titles, user text, subagent names, long-label tooltips, and duplicate numbering.

Add English and Chinese generated copy together. Keep original user content and tool arguments unchanged. Test both full detail records and brief snapshots; the latter deliberately omit archived input and output.

For UI changes, check desktop and narrow screens, keyboard navigation, reduced motion, all three tabs, empty chats, linked subagents, and persistent settings. Use synthetic records and temporary journals for tests.

## Pull requests and reports

Describe the triggering problem, resulting behavior, and checks run. Include a screenshot for visible changes. Bug reports should identify the plugin and Harness versions and provide a minimal reproduction with masked examples. Do not upload real journals containing private data or credentials.

The checked-in runtime bundles allow GitHub installation. Rebuild `lib` when changing source. Do not alter bundled model weights or third-party artwork as an incidental UI change.

## License

Contributions to plugin code use the repository's MIT license. Original character assets remain under their separate upstream noncommercial and attribution terms. Model-training reproduction is outside the current source release: the original training scripts and detailed training evidence are unavailable here.
