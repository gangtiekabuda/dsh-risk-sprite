/** Portable forward pass of the exported PyTorch TextCNN + RGCN (schema 2).
 * All loops and text windows are bounded; no Python, model API or native addon at runtime.
 */
export interface EventInput {
  text: string;
  tool: string;
  role: string;
  index: number;
  error: boolean | null;
}
export interface ModelInput {
  task: string;
  candidate: EventInput;
  history: EventInput[];
}
export interface NeuralModel {
  schema: 2;
  version: string;
  target: string;
  vocabulary: Record<string, number>;
  maxTokens: number;
  maxNodes: number;
  featureDim: number;
  thresholds: { warn: number; high: number };
  calibrated: false;
  weights: Record<string, unknown>;
  labelScope: string;
}
export interface Prediction {
  probability: number | null;
  taskFailure: number | null;
  level: "green" | "amber" | "red" | "unknown";
  coverage: number;
  reasons: string[];
  latencyMs: number;
  calibrated: false;
}
const cut = (s: string, n: number) => Array.from(s).slice(0, n).join("");
export function tokens(s: string): string[] {
  return (
    cut(s, 16000)
      .toLowerCase()
      .match(/[a-z_][a-z_0-9]*|\d+(?:\.\d+)?|[\u3400-\u9fff]|[^\s\w]/gu) ?? []
  );
}
export function canonical(value: unknown, depth = 0): string {
  if (depth > 20) return "null";
  if (Array.isArray(value))
    return "[" + value.map((v) => canonical(v, depth + 1)).join(",") + "]";
  if (value && typeof value === "object") {
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map(
          (k) =>
            JSON.stringify(k) +
            ":" +
            canonical((value as Record<string, unknown>)[k], depth + 1),
        )
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value) ?? "null";
}
function hash32(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
  return h;
}
function arrayShape(value: unknown, dims: number[]): boolean {
  return dims.length === 0
    ? typeof value === "number" && Number.isFinite(value)
    : Array.isArray(value) &&
        value.length === dims[0] &&
        value.every((v) => arrayShape(v, dims.slice(1)));
}
export function validateModel(m: NeuralModel): NeuralModel {
  if (
    m.schema !== 2 ||
    m.maxTokens !== 128 ||
    m.maxNodes !== 17 ||
    m.featureDim !== 24 ||
    !m.weights ||
    !m.vocabulary ||
    m.calibrated !== false
  )
    throw new Error("Invalid neural model schema");
  const vocabSize = (m.weights["embedding.weight"] as unknown[])?.length;
  if (
    !Number.isInteger(vocabSize) ||
    vocabSize < 3 ||
    vocabSize > 8192 ||
    Object.values(m.vocabulary).some(
      (v) => !Number.isInteger(v) || v < 2 || v >= vocabSize,
    )
  )
    throw new Error("Invalid vocabulary");
  const shapes: Record<string, number[]> = {
    "embedding.weight": [vocabSize, 24],
    "conv.weight": [24, 24, 3],
    "conv.bias": [24],
    "semantic.weight": [32, 24],
    "semantic.bias": [32],
    "graph_input.weight": [24, 24],
    "graph_input.bias": [24],
    "fusion.weight": [32, 56],
    "fusion.bias": [32],
    "head.weight": [2, 32],
    "head.bias": [2],
  };
  for (let l = 0; l < 2; l++) {
    shapes[`graph_self.${l}.weight`] = [24, 24];
    shapes[`graph_self.${l}.bias`] = [24];
    for (let r = 0; r < 3; r++) shapes[`graph_rel.${l}.${r}.weight`] = [24, 24];
  }
  if (
    Object.entries(shapes).some(
      ([key, dims]) => !arrayShape(m.weights[key], dims),
    ) ||
    !Number.isFinite(m.thresholds?.warn) ||
    !Number.isFinite(m.thresholds?.high) ||
    m.thresholds.warn < 0 ||
    m.thresholds.high > 1 ||
    m.thresholds.warn >= m.thresholds.high
  )
    throw new Error("Invalid neural weights/thresholds");
  return m;
}
export function featurize(
  input: ModelInput,
  vocabulary: Record<string, number>,
) {
  const history = input.history.slice(-16),
    events = [...history, input.candidate];
  const semantic = [
    ...tokens(input.task).slice(0, 32),
    "<sep>",
    ...tokens(input.candidate.text).slice(0, 63),
    "<sep>",
    ...tokens(
      history
        .slice(-2)
        .map((e) => e.text)
        .join(" "),
    ).slice(-31),
  ].slice(0, 128);
  const ids = semantic.map((t) =>
    Object.hasOwn(vocabulary, t) ? vocabulary[t] : 1,
  );
  while (ids.length < 128) ids.push(0);
  const nodes = Array.from({ length: 17 }, () => Array<number>(24).fill(0));
  const adj = Array.from({ length: 3 }, () =>
    Array.from({ length: 17 }, () => Array<number>(17).fill(0)),
  );
  for (let i = 0; i < events.length; i++) {
    const e = events[i],
      prev = events.slice(0, i),
      known = prev.filter((v) => v.error !== null);
    const values = [
      Number(i === events.length - 1),
      Number(e.role === "environment"),
      Number(!["reply", ""].includes(e.tool)),
      i / 16,
      Math.min(Math.log1p(e.index) / 5, 2),
      Math.min(Math.log1p(Array.from(e.text).length) / 10, 2),
      Math.min(tokens(e.text).length / 128, 2),
      Math.min(prev.filter((v) => v.text === e.text).length, 5) / 5,
      Number(e.error === true),
      Number(e.error !== null),
      known.filter((v) => v.error === true).length / Math.max(1, known.length),
      Math.min(e.text.split("\n").length - 1, 10) / 10,
    ];
    values.forEach((v, j) => (nodes[i][j] = Math.fround(v)));
    nodes[i][12 + (hash32(e.role) % 6)] = 1;
    nodes[i][18 + (hash32(e.tool) % 6)] = 1;
    if (i) adj[0][i][i - 1] = 1;
    for (const [r, key] of [
      [1, "role"],
      [2, "tool"],
    ] as const)
      for (let j = i - 1; j >= 0; j--)
        if (events[j][key] === e[key]) {
          adj[r][i][j] = 1;
          break;
        }
  }
  return {
    ids,
    nodes,
    adj,
    last: events.length - 1,
    coverage: semantic.length
      ? semantic.filter((t) => Object.hasOwn(vocabulary, t)).length /
        semantic.length
      : 0,
  };
}
export function infer(model: NeuralModel, input: ModelInput): [number, number] {
  const { ids, nodes, adj, last } = featurize(input, model.vocabulary),
    w = model.weights;
  const vector = (name: string) => w[name] as number[];
  const matrix = (name: string) => w[name] as number[][];
  const linear = (name: string, x: number[], bias = true) =>
    matrix(name + ".weight").map((row, i) =>
      row.reduce(
        (s, v, j) => s + v * x[j],
        bias ? vector(name + ".bias")[i] : 0,
      ),
    );
  const relu = (x: number[]) => x.map((v) => Math.max(0, v));
  const embedding = matrix("embedding.weight"),
    conv = w["conv.weight"] as number[][][];
  const pooled = Array<number>(24).fill(-1e4);
  for (let t = 0; t < ids.length; t++)
    if (ids[t] !== 0)
      for (let o = 0; o < 24; o++) {
        let v = vector("conv.bias")[o];
        for (let c = 0; c < 24; c++)
          for (let k = 0; k < 3; k++) {
            const p = t + k - 1;
            if (p >= 0 && p < ids.length)
              v += conv[o][c][k] * embedding[ids[p]][c];
          }
        pooled[o] = Math.max(pooled[o], v, 0);
      }
  const semantic = relu(linear("semantic", pooled));
  let graph = nodes
    .slice(0, last + 1)
    .map((x) => relu(linear("graph_input", x)));
  for (let l = 0; l < 2; l++) {
    const self = graph.map((x) => linear(`graph_self.${l}`, x));
    for (let r = 0; r < 3; r++) {
      const transformed = graph.map((x) =>
        linear(`graph_rel.${l}.${r}`, x, false),
      );
      for (let i = 0; i <= last; i++)
        for (let j = 0; j <= last; j++)
          if (adj[r][i][j])
            for (let k = 0; k < 24; k++) self[i][k] += transformed[j][k];
    }
    graph = self.map(relu);
  }
  const logits = linear(
    "head",
    relu(linear("fusion", [...semantic, ...graph[last]])),
  );
  return logits.map(
    (v) => 1 / (1 + Math.exp(-Math.max(-40, Math.min(40, v)))),
  ) as [number, number];
}
export function predict(model: NeuralModel, input: ModelInput): Prediction {
  const start = performance.now();
  const f = featurize(input, model.vocabulary),
    reasons: string[] = [];
  if (!input.candidate.text.trim())
    return {
      probability: null,
      taskFailure: null,
      level: "unknown",
      coverage: 0,
      reasons: ["empty_action"],
      latencyMs: performance.now() - start,
      calibrated: false,
    };
  if (!input.task.trim()) reasons.push("missing_task");
  if (f.coverage < 0.1)
    return {
      probability: null,
      taskFailure: null,
      level: "unknown",
      coverage: f.coverage,
      reasons: [...reasons, "low_coverage"],
      latencyMs: performance.now() - start,
      calibrated: false,
    };
  if (input.history.some((e) => e.text === input.candidate.text))
    reasons.push("repeat_count");
  if (input.history.some((e) => e.error === true)) reasons.push("error_rate");
  const [probability, failure] = infer(model, input);
  // Task-level predictions require a task. Scores are uncalibrated, not claimed frequencies.
  return {
    probability,
    taskFailure: input.task.trim() ? failure : null,
    level:
      probability >= model.thresholds.high
        ? "red"
        : probability >= model.thresholds.warn
          ? "amber"
          : "green",
    coverage: f.coverage,
    reasons,
    latencyMs: performance.now() - start,
    calibrated: false,
  };
}
