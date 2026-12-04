# Model card — AFTraj TextCNN + relational graph

The bundled model identifies itself as `aftraj-textcnn-rgcn-v1`. Plugin 0.4.7 preserves the existing weights. Its two sigmoid outputs are **experimental, uncalibrated estimates**, not verified probabilities of operational safety or engineering success.

## Evidence shipped in this repository

- `models/neural/neural-model.json`: weights, vocabulary, architecture, and inference metadata.
- `models/neural/evaluation.json`: archived training setup and aggregate evaluation.
- `models/neural/training-log.json`: archived epoch log.
- `src/neural.ts`: Node.js inference and model validation.

The following training facts describe the archived files and earlier model documentation. Model training was not rerun for this release. The original Python pipeline, dataset download, split IDs, label audit, per-sample predictions, and framework-parity fixtures are **not included**. Rebuilding and testing the plugin is supported; complete training reproduction and independent split auditing are not supported by this source release.

## Archived training setup

Earlier documentation identifies AFTraj revision `11191169d3d99298df098eee8d83db425117faba`, with 2,276 trajectories. It describes grouping by source task family and normalized task text to isolate related tasks, including official test tasks.

The evaluation file records 1,817 training trajectories / 10,814 prefixes and 459 test trajectories / 3,027 prefixes; 1,164 training groups and 217 test groups. Without the missing split manifests these group assignments cannot be independently audited here.

One fit used 20 epochs, seed 42, CPU, PyTorch `2.14.1+cpu`, NumPy `2.5.2`, and 108,026 parameters. Archived documentation specifies batch size 64, AdamW learning rate 0.001, weight decay 0.0001, dropout 0.1, and gradient clipping 1.0. Recorded training time is approximately 26.45 seconds, excluding preparation and dependency installation. The evaluation states no hyperparameter search, ablations, or use of test metrics during training.

## Inputs and architecture

The documented token window contains up to 32 task tokens, 63 candidate-action tokens, and 31 recent-history tokens plus separators, within 128 tokens. Unseen words map to `UNK`.

A 24-dimensional embedding and width-3 TextCNN with 24 channels form a 32-dimensional text representation. Up to 16 historical events plus the candidate use 24 numerical / role / tool attributes per node and two 24-dimensional relational graph layers. Relations link the previous event, most recent same-role event, and most recent same-tool event. The fused representation passes through a 56→32→2 head with independent sigmoid outputs.

Online prediction occurs **before** a tool executes. Completed results enter the history used for later predictions. The current call's result never overwrites its prior estimate. Loaded journal records support display only and are not replayed into model inference.

The latest native user message becomes the current task. A missing task hides the final-task estimate. Vocabulary coverage and unrecognized tools can limit reliability; performance on arbitrary Chinese-only tasks has not been established.

## Targets

The documented critical-error target marks eligible safe candidates as 0. In unsafe trajectories, candidates before the annotated critical step are 0, that step is 1, and later steps are masked. A 0 does not prove the absence of minor errors. Environment, user, and system events are not action candidates.

The task-failure target is documented as reference-answer correctness for restricted arithmetic, closed-set, or exact-match answers. Missing or unverifiable answers are masked. It is not a general measure of completion for coding or open-ended engineering work.

Recorded label counts:

| Split / target       | Negative | Positive | Masked |
| -------------------- | -------: | -------: | -----: |
| Train critical error |    8,652 |      882 |  1,280 |
| Test critical error  |    2,562 |      206 |    259 |
| Train task failure   |    4,091 |    2,481 |  4,242 |
| Test task failure    |      690 |      473 |  1,864 |

## Archived held-out metrics

| Target         |   AUROC | Average precision | Brier score |
| -------------- | ------: | ----------------: | ----------: |
| Critical error | 0.81795 |           0.30548 |     0.20181 |
| Task failure   | 0.78402 |           0.75333 |     0.22091 |

Critical-error average precision in the agentic domain is 0.12771. Coding critical-error AP is 0.96223, but earlier documentation states those unsafe examples were manually injected. This does not establish real-world engineering reliability. The coding domain contains **zero valid task-failure test labels**; that head is especially unsupported for engineering completion.

Earlier documentation reports a maximum framework / Node output difference of 4.43e-7 across 12 selected held-out prefixes and a local 300-call p95 latency of approximately 2.97 ms. These are historical measurements; the original parity fixtures are unavailable and those measurements were not independently reproduced for 0.4.7.

## Display and deployment limits

The UI scales the raw critical-error output to 0–100 without a percent sign. A score of 35 or above receives an attention color; the model's stored thresholds are retained. Pink requires reported execution failure or an explicit goal-conflict rule, rather than a high model output alone. Ordinary deletion and publishing syntax receive yellow attention.

English and Chinese rules recognize a small set of explicit source-preservation and read-only constraints. They are presentation evidence, independent of the neural score. They are not a general intent-alignment classifier.

The plugin observes and reminds. It never blocks, cancels, approves, or bypasses execution. Green does not guarantee success, safety, or correctness. Production calibration, robust engineering validation, and broader language evaluation remain outstanding.

Dataset attribution: Boxuan Zhang et al., _AgentForesight: Online Auditing for Early Failure Prediction in Multi-Agent Systems_, [AFTraj](https://huggingface.co/datasets/ZBox008003/AFTraj).
