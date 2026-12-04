# Da Fei Yu · Risk Sprite

**Version 0.4.7 · English open-source edition**

A whale companion for DeepSeek Harness that follows your current chat, replays every retained tool call on a continuous ring, and highlights reported execution errors and possible goal conflicts. Scoring runs locally with bundled model weights.

[简体中文](README.zh-CN.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Model card](docs/MODEL_CARD.md)

## Install

In Harness, open **Plugins → Add plugin → Package name or address** and enter:

```text
https://github.com/gangtiekabuda/dsh-risk-sprite
```

Enable the plugin and fully restart Harness after installing or updating.

For a pinned version, download [dsh-risk-sprite-0.4.7.tgz](https://github.com/gangtiekabuda/dsh-risk-sprite/releases/download/v0.4.7/dsh-risk-sprite-0.4.7.tgz), then choose **Plugins → Add plugin → Install third-party plugin** and select the downloaded file. Menu wording can vary with the host language.

The project is distributed through GitHub. It has not been published to npm, so entering only `dsh-risk-sprite` is not a supported installation route.

**Compatibility baseline:** Harness `0.2.1-alpha.3`, Cordis `4.0.5-alpha.2`, Node.js 24+. Runtime use does not require Python, a GPU, or a separate model API key.

## What you can do

- **Follow the current chat.** Changing chats switches the ring, history, scores, and alerts. Background calls in other chats do not take over your view. An empty chat shows a waiting state.
- **Recognize sessions.** The selector shows real chat titles, recorded task text, or subagent names. Long labels have full-text tooltips; duplicates receive numbers.
- **Replay every retained step.** Drag, scroll, use arrow keys, enter a step number, or use the progress slider. The ring wraps from the last step to the first. Browsing earlier steps preserves your position when new calls arrive.
- **Inspect actual operations.** Both the ring and history show recorded commands, paths, or parameters. Expand a call to load the full masked input, response, error details, exit code, and duration.
- **Review linked subagents.** Only native `origin: subagent` / `parentSession` relationships establish a family. Forks are not treated as subagents.
- **Choose your display.** English is the default, including in a Chinese host. Open **Display settings → Interface language** to select English or 简体中文. Language, size, and pet / minimized / hidden modes persist locally. Reopen hidden displays from the sidebar's **Da Fei Yu settings**.

The three panel views are **Session replay**, **Risk rhythm**, and **All action history**. Original user text, file paths, commands, and tool responses keep their original language.

## Scores and colors

Scores display the unchanged model output on a 0–100 scale; they are not calibrated failure percentages.

| Color  | Meaning                                                                                                         |
| ------ | --------------------------------------------------------------------------------------------------------------- |
| Green  | No execution error or explicit goal conflict observed; model score below 35                                     |
| Yellow | Elevated estimate, ordinary deletion, or repository publishing / destructive repository syntax; review the call |
| Pink   | Reported execution error, nonzero exit, or an explicit goal conflict recognized by a bounded rule               |
| Gray   | Prediction unavailable or execution interrupted                                                                 |

A high score alone does not turn a call pink. Cancellation or denial is not an execution error. Rules recognize explicit source-preservation and read-only requests in English and Chinese; they do not measure general intent alignment.

Alerts name the actual action. Short error explanations require explicit tool evidence, such as `ENOENT`, `TS2307`, or a timeout. **Seen** dismisses the reminder for the current page session; it does not change the record or execute, pause, cancel, or approve anything.

The native Harness trajectory receives score badges through the verified alpha.3 `data-trajectory-row-key` contract. Ambiguous call identities are not guessed. Host changes to that DOM contract may require an adapter update; the panel itself is independent of these badges.

## Build and preview

The repository includes TypeScript source, original character assets, tests, build scripts, the lockfile, prebuilt runtime bundles, and the three available model files.

```sh
git clone https://github.com/gangtiekabuda/dsh-risk-sprite.git
cd dsh-risk-sprite
pnpm install --frozen-lockfile --ignore-scripts
pnpm run check
pnpm run demo:build
pnpm run preview
```

Open <http://127.0.0.1:4173>. `demo:build` also creates `../risk-sprite-preview-en.html`, a self-contained file that opens directly in a browser. It uses the same UI components and display rules as the plugin.

The preview uses simulated records and never executes its displayed commands. It includes 42 cleanup calls, two subagents, an eight-call documentation chat, and an empty new chat. Controls add errors, a source-deletion conflict, successful high-score calls, and a 3,500-step replay. The preview shell stays English; the plugin panel supports both languages.

To create a local installer after building:

```sh
pnpm pack --pack-destination ..
```

The original Python training pipeline, raw trajectories, split IDs, label audits, and per-sample predictions are not present in this repository. This release supports rebuilding the plugin and testing its inference implementation; it does not claim to reproduce model training.

## Local data

The default journal is `<Harness profile>/risk-sprite/history-v1.jsonl`. Inputs are masked before JSON serialization, and complete operation parameters are retained. Common credential fields and credential patterns are redacted, but masking is not a guarantee that arbitrary sensitive text will be detected.

Brief polling snapshots omit full inputs and outputs while retaining readable bilingual summaries and up to 240 characters of operation preview. Expanded details use the authenticated local endpoint. Responses and error sections are limited to 32,000 characters. The journal is append-only and unlimited by default.

Archives created by older versions may already contain truncated or missing data. New summaries can be derived from what remains; previously discarded content cannot be recovered. No historical data is rewritten by this release.

Advanced configuration supports `maxSessions`, `maxRecords` (both default to `0`, meaning unlimited), `staleAfterMs` (default `30000`), and `historyPath`. See [the server entry](src/index.ts).

## Model and attribution

The bundled AFTraj TextCNN + relational graph model is experimental and uncalibrated. A green step does not establish safety or successful task completion. See [the model card](docs/MODEL_CARD.md) for archived evaluation results and deployment limits. Version 0.4.7 changes presentation and explicit English intent rules; it does not retrain or replace model weights.

Plugin code is licensed under **MIT**. Bundled character videos and extracted PNG poses have separate upstream terms: **noncommercial use and attribution for public derivatives**. The MIT grant does not cover those assets. See [LICENSE](LICENSE) and [asset provenance](docs/THIRD_PARTY_ASSETS.md).

- Character: [PC2005-cloud / dsh-pet](https://github.com/PC2005-cloud/dsh-pet), version 0.4.9.
- Earlier widget layout reference: [MeteorNOX / DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget).
- Dataset attribution: Boxuan Zhang et al., _AgentForesight: Online Auditing for Early Failure Prediction in Multi-Agent Systems_, [AFTraj](https://huggingface.co/datasets/ZBox008003/AFTraj). Raw dataset records are not bundled.
