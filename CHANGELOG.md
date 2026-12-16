# Changelog

## 0.4.9 — Harness update compatibility

- Read snapshots and expanded details through the new desktop's authenticated Connection / Typert RPC carrier.
- Retain the legacy HTTP adapter and support the new HTTP admission API where available.
- Require owner access for native snapshots, keep cancellations, and never retry a refused RPC through HTTP.
- Declare the native protocol as an optional host peer and allow compatible Cordis 4 versions.
- Preserve current-chat following, readable session names, bilingual masked operation details, and display preferences.
- Verify the production plugin against the installed Harness `0.3.0-rc.3` SDK in an isolated context.

## 0.4.8 — Blue Whale

- Rename the product to **Blue Whale** in English and **蓝鲸鱼** in Chinese.
- Update panel titles, launchers, display settings, accessibility labels, preview, and current documentation.
- Remove the Model and attribution section from the English README.
- Keep the package identifier and GitHub installation address as `dsh-risk-sprite`.

## 0.4.7 — English open-source edition

- English is the default plugin language, independent of the Harness host language.
- Added a persistent English / 简体中文 selector in display settings.
- Localized generated action names, summaries, error explanations, goal-conflict alerts, ring and chart tooltips, and native trajectory badges.
- Preserve user titles, task text, commands, paths, parameters, and responses in their original language.
- Retain bilingual summaries in brief snapshots and recover them from available legacy inputs without rewriting journals.
- Recognize explicit English source-preservation and read-only constraints alongside Chinese rules.
- Provide an English simulated interactive preview, English README, contributor guide, model card, asset provenance, and this changelog.
- Publish complete available TypeScript source, tests, build scripts, and lockfile. No model retraining or asset replacement.

## 0.4.6 — Readable session names

Use native chat titles, recorded tasks, and subagent names instead of session IDs. Add full-text hover labels and duplicate numbering.

## 0.4.5 — Follow current chat

Follow the native selected chat, preserve manual history browsing until the next chat switch, and show waiting states for empty chats. Background work does not steal the view.

## 0.4.4 — Complete operation records

Mask inputs before serialization, retain full operations, show recorded parameters for unfamiliar tools, and derive readable summaries from available older records.

## 0.4.0–0.4.3 — Continuous replay

Introduce and refine the continuous call ring, exact step navigation, original character poses, evidence-based anomaly cards, and linked subagent replay.

## Earlier releases

Historical release notes remain under `docs/CHANGES-*.md` in their original language.
