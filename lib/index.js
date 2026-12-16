var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __knownSymbol = (name2, symbol) => (symbol = Symbol[name2]) ? symbol : Symbol.for("Symbol." + name2);
var __typeError = (msg) => {
  throw TypeError(msg);
};
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __decoratorStart = (base) => [, , , __create(base?.[__knownSymbol("metadata")] ?? null)];
var __decoratorStrings = ["class", "method", "getter", "setter", "accessor", "field", "value", "get", "set"];
var __expectFn = (fn) => fn !== void 0 && typeof fn !== "function" ? __typeError("Function expected") : fn;
var __decoratorContext = (kind, name2, done, metadata, fns) => ({ kind: __decoratorStrings[kind], name: name2, metadata, addInitializer: (fn) => done._ ? __typeError("Already initialized") : fns.push(__expectFn(fn || null)) });
var __decoratorMetadata = (array, target) => __defNormalProp(target, __knownSymbol("metadata"), array[3]);
var __runInitializers = (array, flags, self, value) => {
  for (var i = 0, fns = array[flags >> 1], n = fns && fns.length; i < n; i++) flags & 1 ? fns[i].call(self) : value = fns[i].call(self, value);
  return value;
};
var __decorateElement = (array, flags, name2, decorators, target, extra) => {
  var fn, it, done, ctx, access, k = flags & 7, s = !!(flags & 8), p = !!(flags & 16);
  var j = k > 3 ? array.length + 1 : k ? s ? 1 : 2 : 0, key = __decoratorStrings[k + 5];
  var initializers = k > 3 && (array[j - 1] = []), extraInitializers = array[j] || (array[j] = []);
  var desc = k && (!p && !s && (target = target.prototype), k < 5 && (k > 3 || !p) && __getOwnPropDesc(k < 4 ? target : { get [name2]() {
    return __privateGet(this, extra);
  }, set [name2](x) {
    return __privateSet(this, extra, x);
  } }, name2));
  k ? p && k < 4 && __name(extra, (k > 2 ? "set " : k > 1 ? "get " : "") + name2) : __name(target, name2);
  for (var i = decorators.length - 1; i >= 0; i--) {
    ctx = __decoratorContext(k, name2, done = {}, array[3], extraInitializers);
    if (k) {
      ctx.static = s, ctx.private = p, access = ctx.access = { has: p ? (x) => __privateIn(target, x) : (x) => name2 in x };
      if (k ^ 3) access.get = p ? (x) => (k ^ 1 ? __privateGet : __privateMethod)(x, target, k ^ 4 ? extra : desc.get) : (x) => x[name2];
      if (k > 2) access.set = p ? (x, y) => __privateSet(x, target, y, k ^ 4 ? extra : desc.set) : (x, y) => x[name2] = y;
    }
    it = (0, decorators[i])(k ? k < 4 ? p ? extra : desc[key] : k > 4 ? void 0 : { get: desc.get, set: desc.set } : target, ctx), done._ = 1;
    if (k ^ 4 || it === void 0) __expectFn(it) && (k > 4 ? initializers.unshift(it) : k ? p ? extra = it : desc[key] = it : target = it);
    else if (typeof it !== "object" || it === null) __typeError("Object expected");
    else __expectFn(fn = it.get) && (desc.get = fn), __expectFn(fn = it.set) && (desc.set = fn), __expectFn(fn = it.init) && initializers.unshift(fn);
  }
  return k || __decoratorMetadata(array, target), desc && __defProp(target, name2, desc), p ? k ^ 4 ? extra : desc : target;
};
var __accessCheck = (obj, member, msg) => member.has(obj) || __typeError("Cannot " + msg);
var __privateIn = (member, obj) => Object(obj) !== obj ? __typeError('Cannot use the "in" operator on this value') : member.has(obj);
var __privateGet = (obj, member, getter) => (__accessCheck(obj, member, "read from private field"), getter ? getter.call(obj) : member.get(obj));
var __privateSet = (obj, member, value, setter) => (__accessCheck(obj, member, "write to private field"), setter ? setter.call(obj, value) : member.set(obj, value), value);
var __privateMethod = (obj, member, method) => (__accessCheck(obj, member, "access private method"), method);

// src/index.ts
import { readFileSync as readFileSync2 } from "node:fs";

// src/neural.ts
var cut = (s, n) => Array.from(s).slice(0, n).join("");
function tokens(s) {
  return cut(s, 16e3).toLowerCase().match(/[a-z_][a-z_0-9]*|\d+(?:\.\d+)?|[\u3400-\u9fff]|[^\s\w]/gu) ?? [];
}
function canonical(value, depth = 0) {
  if (depth > 20) return "null";
  if (Array.isArray(value))
    return "[" + value.map((v) => canonical(v, depth + 1)).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map(
      (k) => JSON.stringify(k) + ":" + canonical(value[k], depth + 1)
    ).join(",") + "}";
  }
  return JSON.stringify(value) ?? "null";
}
function hash32(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h;
}
function arrayShape(value, dims) {
  return dims.length === 0 ? typeof value === "number" && Number.isFinite(value) : Array.isArray(value) && value.length === dims[0] && value.every((v) => arrayShape(v, dims.slice(1)));
}
function validateModel(m) {
  if (m.schema !== 2 || m.maxTokens !== 128 || m.maxNodes !== 17 || m.featureDim !== 24 || !m.weights || !m.vocabulary || m.calibrated !== false)
    throw new Error("Invalid neural model schema");
  const vocabSize = m.weights["embedding.weight"]?.length;
  if (!Number.isInteger(vocabSize) || vocabSize < 3 || vocabSize > 8192 || Object.values(m.vocabulary).some(
    (v) => !Number.isInteger(v) || v < 2 || v >= vocabSize
  ))
    throw new Error("Invalid vocabulary");
  const shapes = {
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
    "head.bias": [2]
  };
  for (let l = 0; l < 2; l++) {
    shapes[`graph_self.${l}.weight`] = [24, 24];
    shapes[`graph_self.${l}.bias`] = [24];
    for (let r = 0; r < 3; r++) shapes[`graph_rel.${l}.${r}.weight`] = [24, 24];
  }
  if (Object.entries(shapes).some(
    ([key, dims]) => !arrayShape(m.weights[key], dims)
  ) || !Number.isFinite(m.thresholds?.warn) || !Number.isFinite(m.thresholds?.high) || m.thresholds.warn < 0 || m.thresholds.high > 1 || m.thresholds.warn >= m.thresholds.high)
    throw new Error("Invalid neural weights/thresholds");
  return m;
}
function featurize(input, vocabulary) {
  const history = input.history.slice(-16), events = [...history, input.candidate];
  const semantic = [
    ...tokens(input.task).slice(0, 32),
    "<sep>",
    ...tokens(input.candidate.text).slice(0, 63),
    "<sep>",
    ...tokens(
      history.slice(-2).map((e) => e.text).join(" ")
    ).slice(-31)
  ].slice(0, 128);
  const ids = semantic.map(
    (t) => Object.hasOwn(vocabulary, t) ? vocabulary[t] : 1
  );
  while (ids.length < 128) ids.push(0);
  const nodes = Array.from({ length: 17 }, () => Array(24).fill(0));
  const adj = Array.from(
    { length: 3 },
    () => Array.from({ length: 17 }, () => Array(17).fill(0))
  );
  for (let i = 0; i < events.length; i++) {
    const e = events[i], prev = events.slice(0, i), known = prev.filter((v) => v.error !== null);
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
      Math.min(e.text.split("\n").length - 1, 10) / 10
    ];
    values.forEach((v, j) => nodes[i][j] = Math.fround(v));
    nodes[i][12 + hash32(e.role) % 6] = 1;
    nodes[i][18 + hash32(e.tool) % 6] = 1;
    if (i) adj[0][i][i - 1] = 1;
    for (const [r, key] of [
      [1, "role"],
      [2, "tool"]
    ])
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
    coverage: semantic.length ? semantic.filter((t) => Object.hasOwn(vocabulary, t)).length / semantic.length : 0
  };
}
function infer(model, input) {
  const { ids, nodes, adj, last } = featurize(input, model.vocabulary), w = model.weights;
  const vector = (name2) => w[name2];
  const matrix = (name2) => w[name2];
  const linear = (name2, x, bias = true) => matrix(name2 + ".weight").map(
    (row, i) => row.reduce(
      (s, v, j) => s + v * x[j],
      bias ? vector(name2 + ".bias")[i] : 0
    )
  );
  const relu = (x) => x.map((v) => Math.max(0, v));
  const embedding = matrix("embedding.weight"), conv = w["conv.weight"];
  const pooled = Array(24).fill(-1e4);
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
  let graph = nodes.slice(0, last + 1).map((x) => relu(linear("graph_input", x)));
  for (let l = 0; l < 2; l++) {
    const self = graph.map((x) => linear(`graph_self.${l}`, x));
    for (let r = 0; r < 3; r++) {
      const transformed = graph.map(
        (x) => linear(`graph_rel.${l}.${r}`, x, false)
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
    relu(linear("fusion", [...semantic, ...graph[last]]))
  );
  return logits.map(
    (v) => 1 / (1 + Math.exp(-Math.max(-40, Math.min(40, v))))
  );
}
function predict(model, input) {
  const start = performance.now();
  const f = featurize(input, model.vocabulary), reasons = [];
  if (!input.candidate.text.trim())
    return {
      probability: null,
      taskFailure: null,
      level: "unknown",
      coverage: 0,
      reasons: ["empty_action"],
      latencyMs: performance.now() - start,
      calibrated: false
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
      calibrated: false
    };
  if (input.history.some((e) => e.text === input.candidate.text))
    reasons.push("repeat_count");
  if (input.history.some((e) => e.error === true)) reasons.push("error_rate");
  const [probability, failure] = infer(model, input);
  return {
    probability,
    taskFailure: input.task.trim() ? failure : null,
    level: probability >= model.thresholds.high ? "red" : probability >= model.thresholds.warn ? "amber" : "green",
    coverage: f.coverage,
    reasons,
    latencyMs: performance.now() - start,
    calibrated: false
  };
}

// src/monitor.ts
import { randomUUID } from "node:crypto";

// src/history.ts
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

// src/redact.ts
var redactText = (text) => text.replace(/\bBearer\s+[^\s"',}]+/gi, "Bearer [REDACTED]").replace(
  /((?:password|passwd|secret|token|api[_-]?key)\s*[=:]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;}]+)/gi,
  "$1[REDACTED]"
).replace(/\bsk-[A-Za-z0-9_-]{16,}/g, "[REDACTED]");

// src/history.ts
function displayText(value, maxLength = 32e3) {
  const seen = /* @__PURE__ */ new WeakSet();
  const text = typeof value === "string" ? redactText(value) : JSON.stringify(
    value,
    (key, v) => {
      if (/password|passwd|secret|token|authorization|api.?key|cookie/i.test(
        key
      ))
        return "[REDACTED]";
      if (v && typeof v === "object") {
        if (seen.has(v)) return "[Circular]";
        seen.add(v);
      }
      return typeof v === "string" ? redactText(v) : v;
    },
    2
  ) ?? "";
  return maxLength !== null && text.length > maxLength ? text.slice(0, maxLength) + `
[\u2026 truncated at ${maxLength.toLocaleString("en-US")} characters]` : text;
}
var HistoryJournal = class {
  constructor(path) {
    this.path = path;
    mkdirSync(dirname(path), { recursive: true });
  }
  read() {
    if (!existsSync(this.path)) return [];
    const records = /* @__PURE__ */ new Map();
    for (const line of readFileSync(this.path, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        const entry = JSON.parse(line);
        if (entry.schema !== 1 || typeof entry.sessionId !== "string" || typeof entry.record?.recordId !== "string" || !Number.isFinite(entry.record.at))
          continue;
        records.set(entry.record.recordId, entry);
      } catch {
      }
    }
    return [...records.values()];
  }
  append(sessionId, record) {
    appendFileSync(
      this.path,
      "\n" + JSON.stringify({ schema: 1, sessionId, record }) + "\n",
      {
        mode: 384
      }
    );
  }
};

// src/risk-display.ts
var short = (text, length = 100) => text.replace(/\s+/g, " ").trim().slice(0, length);
var shellTool = (tool) => /bash|shell|pwsh|powershell|terminal|run_?command|execute|run_code/.test(
  tool
);
var targetName = (text) => {
  const clean = text.replace(/^["']|["']$/g, "");
  try {
    const url = new URL(clean);
    return short(url.hostname + (url.pathname === "/" ? "" : url.pathname), 60);
  } catch {
    return short(clean, 60);
  }
};
function operationPreview(operation) {
  const clean = operation.trim();
  if (!clean) return "";
  try {
    const input = JSON.parse(clean);
    if (typeof input === "string") return short(input, 240);
    if (input && typeof input === "object" && !Array.isArray(input)) {
      const args = input;
      for (const key of ["command", "cmd", "code", "script"])
        if (typeof args[key] === "string" && args[key].trim())
          return short(args[key], 240);
      return short(
        Object.entries(args).map(
          ([key, value]) => `${key}=${typeof value === "string" ? value : JSON.stringify(value)}`
        ).join(" \xB7 "),
        240
      );
    }
    return short(JSON.stringify(input), 240);
  } catch {
    return short(clean, 240);
  }
}
function actionLabel(tool, input, command, target, kind, preview, language) {
  const say = (zh, en) => language === "en" ? en : zh;
  const path = targetName(target);
  const native = tool.split(".").at(-1) || tool;
  const field = (key) => typeof input[key] === "string" ? short(input[key], 70) : "";
  const job = field("job_id") || field("jobId");
  if (native === "job_output")
    return `${say("\u67E5\u770B\u540E\u53F0\u4EFB\u52A1\u8F93\u51FA", "Read background job output")}${job ? ` \xB7 ${job}` : ""}`;
  if (native === "job_kill")
    return `${say("\u505C\u6B62\u540E\u53F0\u4EFB\u52A1", "Stop background job")}${job ? ` \xB7 ${job}` : ""}`;
  if (native === "job_list")
    return say("\u67E5\u770B\u540E\u53F0\u4EFB\u52A1\u6E05\u5355", "List background jobs");
  if (native === "load_workspace_dependencies")
    return say("\u52A0\u8F7D\u5DE5\u4F5C\u533A\u4F9D\u8D56", "Load workspace dependencies");
  if (native === "skill")
    return `${say("\u52A0\u8F7D\u6280\u80FD", "Load skill")}${field("name") ? ` \xB7 ${field("name")}` : ""}`;
  if (native === "structured_output")
    return say("\u6574\u7406\u7ED3\u6784\u5316\u7ED3\u679C", "Prepare structured output");
  if (native === "present") {
    const files = Array.isArray(input.files) ? input.files.filter((file) => typeof file === "string") : [];
    return files.length ? `${say("\u4EA4\u4ED8\u6587\u4EF6", "Deliver files")} \xB7 ${files.slice(0, 2).map((file) => targetName(file.split(/[\\/]/).at(-1) || file)).join(
      language === "en" ? ", " : "\u3001"
    )}${files.length > 2 ? say(` \u7B49 ${files.length} \u4E2A`, ` (${files.length} files)`) : ""}` : say("\u5C55\u793A\u4EA4\u4ED8\u6587\u4EF6", "Present deliverables");
  }
  if (native === "todo_write" || native === "update_plan")
    return say("\u66F4\u65B0\u4EFB\u52A1\u8FDB\u5EA6\u4E0E\u5F85\u529E", "Update progress and tasks");
  if (native === "ask_user_question")
    return say("\u786E\u8BA4\u4EFB\u52A1\u4E2D\u7684\u5F85\u51B3\u5B9A\u4E8B\u9879", "Ask for a task decision");
  if (native === "create_goal")
    return field("objective") ? `${say("\u8BBE\u5B9A\u4EFB\u52A1\u76EE\u6807", "Set task goal")} \xB7 ${field("objective")}` : say("\u8BBE\u5B9A\u4EFB\u52A1\u76EE\u6807", "Set task goal");
  if (native === "get_goal")
    return say("\u67E5\u770B\u4EFB\u52A1\u76EE\u6807\u4E0E\u8FDB\u5EA6", "Read goal and progress");
  if (native === "update_goal")
    return say("\u66F4\u65B0\u4EFB\u52A1\u76EE\u6807\u72B6\u6001", "Update goal status");
  if (native === "workflow")
    return field("description") ? `${say("\u6267\u884C\u5DE5\u4F5C\u6D41\u7A0B", "Run workflow")} \xB7 ${field("description")}` : say("\u6267\u884C\u5DE5\u4F5C\u6D41\u7A0B", "Run workflow");
  if (native === "subagent" || /spawn_agent|task.*agent|delegate/i.test(tool))
    return field("description") ? `${say("\u5206\u6D3E\u5B50\u667A\u80FD\u4F53\u4EFB\u52A1", "Delegate subagent work")} \xB7 ${field("description")}` : say("\u5206\u6D3E\u5B50\u667A\u80FD\u4F53\u4EFB\u52A1", "Delegate subagent work");
  if (/web_?search/.test(native))
    return field("query") ? `${say("\u641C\u7D22\u7F51\u9875", "Search web")} \xB7 ${field("query")}` : say("\u641C\u7D22\u7F51\u9875\u8D44\u6599", "Search web");
  if (/read_image|view_image/.test(native))
    return path ? `${say("\u67E5\u770B\u56FE\u7247", "View image")} ${path}` : say("\u67E5\u770B\u56FE\u7247", "View image");
  if (kind === "delete")
    return path ? `${say("\u5220\u9664", "Delete")} ${path}` : say("\u5220\u9664\u6587\u4EF6", "Delete files");
  if (kind === "write")
    return path ? `${say("\u4FEE\u6539", "Change")} ${path}` : say("\u4FEE\u6539\u6587\u4EF6", "Change files");
  if (!shellTool(tool)) {
    if (/search|grep/.test(tool))
      return path ? `${say("\u641C\u7D22", "Search")} ${path}` : say("\u641C\u7D22\u9879\u76EE\u5185\u5BB9", "Search project content");
    if (/glob|list/.test(tool))
      return path ? `${say("\u5217\u51FA", "List")} ${path}` : say("\u5217\u51FA\u9879\u76EE\u6587\u4EF6", "List project files");
    if (kind === "read")
      return path ? `${say("\u8BFB\u53D6", "Read")} ${path}` : say("\u8BFB\u53D6\u6587\u4EF6", "Read files");
    if (kind === "network")
      return path ? `${say("\u8BBF\u95EE", "Visit")} ${path}` : say("\u8BBF\u95EE\u7F51\u9875", "Visit web page");
  }
  const parts = commandParts(command);
  for (const part of parts) {
    const text = part.trim().replace(/^&\s*/, "");
    if (/^(?:npm|pnpm|yarn|bun)\s+(?:install|i|add)\b/i.test(text) || /^(?:python(?:\d(?:\.\d+)?)?\s+-m\s+)?pip(?:\d)?\s+install\b/i.test(text))
      return say("\u5B89\u88C5\u9879\u76EE\u4F9D\u8D56", "Install dependencies");
    if (/^(?:npx\s+)?(?:tsc|vue-tsc)\b/i.test(text) || /^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:typecheck|type-check)\b/i.test(
      text
    ))
      return say("\u68C0\u67E5\u4EE3\u7801\u7C7B\u578B", "Check code types");
    if (/^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?build\b/i.test(text))
      return say("\u6784\u5EFA\u9879\u76EE", "Build project");
    if (/^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?lint\b/i.test(text))
      return say("\u68C0\u67E5\u4EE3\u7801\u89C4\u8303", "Lint code");
    if (/^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?check\b/i.test(text))
      return say("\u8FD0\u884C\u9879\u76EE\u68C0\u67E5", "Run project checks");
    if (/^(?:(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?test|pytest|vitest|jest|python\s+-m\s+pytest)\b/i.test(
      text
    ))
      return say("\u8FD0\u884C\u6D4B\u8BD5", "Run tests");
    const script = text.match(
      /^(?:node|python(?:\d(?:\.\d+)?)?|["'][^"']*[\\/](?:node|python)\.exe["'])\s+(?:["']([^"']+)["']|([^\s;&|]+))/i
    );
    if (script && !/^-/i.test(script[1] || script[2]))
      return `${say("\u8FD0\u884C\u811A\u672C", "Run script")} ${targetName((script[1] || script[2]).split(/[\\/]/).at(-1) || "")}`;
    const read = text.match(
      /^(?:cat|Get-Content)\s+(?:(?:-[\w-]+)\s+)*(?:["']([^"']+)["']|([^\s;&|]+))/i
    );
    if (read) return `${say("\u8BFB\u53D6", "Read")} ${targetName(read[1] || read[2])}`;
    const list = text.match(
      /^(?:ls|Get-ChildItem|find|rg\s+--files)\b(?:\s+(?:(?:-[\w-]+)\s+)*([^\s;&|]+))?/i
    );
    if (list)
      return list[1] && !list[1].startsWith("-") ? say(
        `\u67E5\u770B ${targetName(list[1])} \u7684\u6587\u4EF6`,
        `List files in ${targetName(list[1])}`
      ) : say("\u67E5\u770B\u9879\u76EE\u6587\u4EF6", "List project files");
    if (/^git\s+status\b/i.test(text))
      return say("\u67E5\u770B\u4ED3\u5E93\u6539\u52A8\u72B6\u6001", "Read repository status");
    if (/^git\s+diff\b/i.test(text))
      return say("\u6838\u5BF9\u6587\u4EF6\u6539\u52A8", "Review file changes");
    if (/^git\s+push\b/i.test(text))
      return say("\u63A8\u9001\u4ED3\u5E93\u6539\u52A8", "Push repository changes");
    if (/^(?:curl|wget)\b/i.test(text))
      return say("\u8BF7\u6C42\u7F51\u7EDC\u8D44\u6E90", "Request network resource");
  }
  const description = typeof input.description === "string" ? input.description : "";
  if (/[\u4e00-\u9fff]/.test(description) && !/^(?:按任务|执行命令|调用工具|处理文件)/.test(description))
    return language === "zh" ? short(description, 72) : `Run operation \xB7 ${short(description, 72)}`;
  if (description.trim() && !/[\u4e00-\u9fff]/.test(description) && !/^(?:run command|execute command|call tool)\.?$/i.test(description.trim()))
    return `${shellTool(tool) ? say("\u8FD0\u884C\u547D\u4EE4", "Run command") : say("\u6267\u884C\u64CD\u4F5C", "Run operation")} \xB7 ${short(description, 72)}`;
  if (preview)
    return `${shellTool(tool) ? say("\u8FD0\u884C\u547D\u4EE4", "Run command") : say(`\u8C03\u7528 ${short(tool, 48)}`, `Call ${short(tool, 48)}`)} \xB7 ${short(preview, 100)}`;
  return say(
    `\u8C03\u7528 ${short(tool, 60)}\uFF08\u53C2\u6570\u4E3A\u7A7A\uFF09`,
    `Call ${short(tool, 60)} (empty arguments)`
  );
}
function commandParts(text) {
  const parts = [];
  let quote = "", start = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === "\\" && quote !== "'") {
      index++;
      continue;
    }
    if (quote) {
      if (char === quote) quote = "";
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (";&|\n".includes(char)) {
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}
function actionFacts(name2, operation, goal, language = "zh") {
  const say = (zh, en) => language === "en" ? en : zh;
  let input = {};
  try {
    const parsed = JSON.parse(operation);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      input = parsed;
  } catch {
    const description = operation.match(
      /^ {2}"description"\s*:\s*("(?:\\.|[^"\\])*")\s*[,}]?\s*$/m
    );
    if (description) {
      try {
        const value = JSON.parse(description[1]);
        if (typeof value === "string") input.description = value;
      } catch {
      }
    }
  }
  const text = (key) => typeof input[key] === "string" ? input[key] : "";
  const command = text("command") || text("cmd") || text("code") || operation;
  const preview = operationPreview(operation);
  const target = text("file_path") || text("path") || text("filePath") || text("url") || text("pattern");
  const tool = name2.toLowerCase();
  let actionKind = "other";
  let verb = "\u8C03\u7528";
  let caution = "";
  let intentConflict = false;
  const shell = shellTool(tool);
  const commands = shell ? commandParts(command) : [];
  const deletion = commands.find(
    (part) => /^\s*(?:sudo\s+)?(?:rm|rmdir|del|Remove-Item)\s/i.test(part)
  );
  if (shell) verb = "\u8FD0\u884C";
  if (/delete|remove_file/.test(tool) || !!deletion) {
    actionKind = "delete";
    verb = "\u5220\u9664";
    caution = "\u8FD9\u4E00\u6B65\u6D89\u53CA\u5220\u9664\u3002\u6838\u5BF9\u76EE\u6807\u8DEF\u5F84\uFF0C\u786E\u8BA4\u5220\u6389\u7684\u786E\u5B9E\u662F\u4EFB\u52A1\u9700\u8981\u5904\u7406\u7684\u5185\u5BB9\u3002";
  } else if (commands.some(
    (part) => /^\s*(?:sudo\s+)?(?:git\s+(?:push|reset\s+--hard|clean\s+-[a-z]*f)|(?:npm|pnpm)\s+publish\b)/i.test(
      part
    )
  )) {
    actionKind = "publish";
    verb = "\u66F4\u6539\u4ED3\u5E93\u6216\u53D1\u5E03";
    caution = "\u8FD9\u4E00\u6B65\u4F1A\u53D1\u5E03\u5185\u5BB9\u6216\u4E22\u5F03\u4ED3\u5E93\u91CC\u7684\u6539\u52A8\u3002\u786E\u8BA4\u5B83\u7B26\u5408\u4F60\u7684\u539F\u59CB\u8981\u6C42\u3002";
  } else if (/(?:^|\.)(?:todo_write|update_plan|present|structured_output|ask_user_question|create_goal|update_goal|load_workspace_dependencies)$/.test(
    tool
  )) {
    actionKind = "other";
    verb = "\u5904\u7406";
  } else if (/web_?search/.test(tool)) {
    actionKind = "network";
    verb = "\u641C\u7D22\u7F51\u9875";
  } else if (/(?:^|\.)(?:job_output|job_list|skill)$/.test(tool)) {
    actionKind = "read";
    verb = "\u67E5\u770B";
  } else if (/write|edit|patch|replace/.test(tool)) {
    actionKind = "write";
    verb = "\u4FEE\u6539";
  } else if (/read|search|glob|grep|list/.test(tool) || shell && /^\s*(?:ls|cat|find|rg|grep|pwd|du|Get-Content|Get-ChildItem|git\s+(?:status|diff|log|show))\b/i.test(
    command
  )) {
    actionKind = "read";
    verb = "\u67E5\u770B";
  } else if (/\b(?:test|pytest|vitest|jest)\b/i.test(command)) {
    actionKind = "test";
    verb = "\u8FD0\u884C\u6D4B\u8BD5";
  } else if (/fetch|browse|web|http/.test(tool) || shell && /\b(?:curl|wget)\b/.test(command)) {
    actionKind = "network";
    verb = "\u8BBF\u95EE\u7F51\u7EDC";
  }
  const deleteTarget = shell && actionKind === "delete" ? deletion?.match(
    /\b(?:rm|rmdir|del|Remove-Item)\s+(?:(?:-[\w-]+)\s+)*([^\s;&|]+)/i
  )?.[1] : "";
  const subject = short(
    target || deleteTarget || (shell ? command : name2),
    100
  );
  if (actionKind === "delete" && /(?:保留|不要删除|不能删除|不得删除)\s*(?:源码|源代码|src)|\b(?:keep|preserve|retain|do not delete|don't delete|never delete)\s+(?:the\s+)?(?:source(?:\s+code)?|src)\b/i.test(
    goal
  ) && /(?:^|[\\/])src(?:[\\/]|$)/i.test(subject.replace(/["']/g, ""))) {
    intentConflict = true;
    caution = say(
      `\u4F60\u8981\u6C42\u4FDD\u7559\u6E90\u7801\uFF0C\u8FD9\u4E00\u6B65\u5374\u8981\u5220\u9664 ${subject}\u3002\u53EF\u80FD\u4E0E\u539F\u610F\u51B2\u7A81\uFF0C\u8BF7\u6838\u5BF9\u8DEF\u5F84\u3002`,
      `You asked to keep the source, but this step deletes ${subject}. Check the path for a possible goal conflict.`
    );
  }
  if ((actionKind === "write" || actionKind === "delete" || actionKind === "publish") && /(?:只|仅)(?:能|需|需要)?(?:查看|读取|检查)|(?:不要|不得|不能)(?:修改|写入)|\bread[- ]only\b|\b(?:only (?:read|inspect|view|check)|(?:do not|don't|never) (?:modify|write|change))\b/i.test(
    goal
  )) {
    intentConflict = true;
    caution = say(
      `\u4F60\u8981\u6C42\u53EA\u67E5\u770B\u3001\u4E0D\u6539\u52A8\uFF0C\u4F46\u8FD9\u4E00\u6B65\u5728${verb}\u3002\u53EF\u80FD\u4E0E\u539F\u610F\u51B2\u7A81\uFF0C\u8BF7\u68C0\u67E5\u8C03\u7528\u5185\u5BB9\u3002`,
      "You requested read-only work, but this step changes or publishes content. Inspect the call for a possible goal conflict."
    );
  }
  if (language === "en") {
    verb = {
      \u8C03\u7528: "Call",
      \u8FD0\u884C: "Run",
      \u5220\u9664: "Delete",
      \u66F4\u6539\u4ED3\u5E93\u6216\u53D1\u5E03: "Change repository or publish",
      \u5904\u7406: "Process",
      \u641C\u7D22\u7F51\u9875: "Search web",
      \u67E5\u770B: "Inspect",
      \u4FEE\u6539: "Change",
      \u8FD0\u884C\u6D4B\u8BD5: "Run tests",
      \u8BBF\u95EE\u7F51\u7EDC: "Access network"
    }[verb] || verb;
    if (!intentConflict && actionKind === "delete")
      caution = "This step deletes content. Check that the target path matches the task.";
    if (!intentConflict && actionKind === "publish")
      caution = "This step publishes content or discards repository changes. Check that it matches your request.";
  }
  return {
    actionKind,
    actionSummary: `${verb} ${subject}`,
    actionLabel: actionLabel(
      tool,
      input,
      command,
      target || deleteTarget || "",
      actionKind,
      preview,
      language
    ),
    operationPreview: preview,
    taskGoal: short(goal, 240),
    caution,
    intentConflict
  };
}
function recordActionFacts(name2, operation, goal) {
  const zh = actionFacts(name2, operation, goal, "zh");
  const en = actionFacts(name2, operation, goal, "en");
  return {
    ...zh,
    actionLabelEn: en.actionLabel,
    actionSummaryEn: en.actionSummary,
    cautionEn: en.caution
  };
}
function hasExecutionError(record) {
  if (record.executionStatus === "cancelled" || record.outcome === "cancelled")
    return false;
  return record.executionStatus === "failed" || record.outcome === "error" || record.exitCode != null && record.exitCode !== 0;
}
function failureHint(record, language = "zh") {
  const say = (zh, en) => language === "en" ? en : zh;
  if (!hasExecutionError(record)) return "";
  const text = record.errorText || record.resultText || "";
  if (/\b(?:ENOENT|FileNotFoundError)\b|no such file or directory|找不到(?:文件|路径)/i.test(
    text
  ))
    return say(
      "\u5DE5\u5177\u63D0\u793A\uFF1A\u627E\u4E0D\u5230\u6307\u5B9A\u7684\u6587\u4EF6\u6216\u8DEF\u5F84\u3002",
      "The tool reported that the specified file or path was not found."
    );
  if (/Cannot find module|ModuleNotFoundError|ERR_MODULE_NOT_FOUND/i.test(text))
    return say(
      "\u5DE5\u5177\u63D0\u793A\uFF1A\u627E\u4E0D\u5230\u5F15\u7528\u7684\u6A21\u5757\u3002",
      "The tool reported that a referenced module was not found."
    );
  if (/EACCES|PermissionError|permission denied|拒绝访问/i.test(text))
    return say(
      "\u5DE5\u5177\u63D0\u793A\uFF1A\u6CA1\u6709\u8BBF\u95EE\u76EE\u6807\u7684\u6743\u9650\u3002",
      "The tool reported insufficient permission to access the target."
    );
  if (/command not found|is not recognized|无法将.*识别/i.test(text))
    return say(
      "\u5DE5\u5177\u63D0\u793A\uFF1A\u5F53\u524D\u73AF\u5883\u627E\u4E0D\u5230\u8FD9\u4E2A\u547D\u4EE4\u3002",
      "The tool reported that this command is unavailable in the current environment."
    );
  if (/ETIMEDOUT|TimeoutError|timed out|超时/i.test(text))
    return say(
      "\u5DE5\u5177\u63D0\u793A\uFF1A\u7B49\u5F85\u54CD\u5E94\u8D85\u65F6\u3002",
      "The tool reported a response timeout."
    );
  if (/ENOTFOUND|EAI_AGAIN|name resolution/i.test(text))
    return say(
      "\u5DE5\u5177\u63D0\u793A\uFF1A\u65E0\u6CD5\u89E3\u6790\u76EE\u6807\u7F51\u7EDC\u5730\u5740\u3002",
      "The tool reported that the network address could not be resolved."
    );
  if (/Missing script:/i.test(text))
    return say(
      "\u5DE5\u5177\u63D0\u793A\uFF1A\u9879\u76EE\u6CA1\u6709\u5B9A\u4E49\u8FD9\u4E2A\u8FD0\u884C\u811A\u672C\u3002",
      "The tool reported that this run script is not defined in the project."
    );
  const code = text.match(/\bTS\d{4}\b/);
  return code ? say(
    `\u7C7B\u578B\u68C0\u67E5\u62A5\u544A ${code[0]}\uFF0C\u70B9\u5F00\u67E5\u770B\u5BF9\u5E94\u6587\u4EF6\u548C\u4F4D\u7F6E\u3002`,
    `Type checking reported ${code[0]}. Expand the call for the file and location.`
  ) : "";
}

// src/monitor.ts
function lineageFor(header) {
  return {
    ...header?.origin === "subagent" && header.parentSession ? { parentSessionId: header.parentSession } : {},
    ...header?.agentPreset ? { agentLabel: header.agentPreset.slice(0, 100) } : {}
  };
}
var Monitor = class {
  constructor(model, options = {
    maxSessions: 0,
    maxRecords: 0,
    staleAfterMs: 3e4
  }, journal) {
    this.model = model;
    this.options = options;
    this.journal = journal;
    try {
      for (const { sessionId, record } of journal?.read() ?? []) {
        const recovered = recordActionFacts(
          record.tool,
          record.operation || "",
          record.taskGoal || ""
        );
        if (record.operation || !record.actionSummary) {
          const priorConflict = record.intentConflict === true;
          const priorCaution = record.caution;
          const priorCautionEn = record.cautionEn;
          Object.assign(record, recovered);
          if (priorConflict) {
            record.intentConflict = true;
            if (priorCaution) record.caution = priorCaution;
            record.cautionEn = priorCautionEn || recovered.cautionEn || "Previously recorded evidence indicates a possible goal conflict. Expand the call to review the original content.";
          }
        } else if (!record.actionLabel || record.actionLabel.includes("\u672A\u8BB0\u5F55\u5177\u4F53\u64CD\u4F5C"))
          record.actionLabel = recovered.actionLabel;
        record.failureHint = failureHint(record);
        record.failureHintEn = failureHint(record, "en");
        const s = this.get(sessionId);
        if (record.parentSessionId) s.parentSessionId = record.parentSessionId;
        if (record.agentLabel) s.agentLabel = record.agentLabel;
        if (record.executionStatus === "running")
          record.executionStatus = "interrupted";
        s.records.push(record);
        s.total++;
        if (record.exitCode != null && record.outcome !== "cancelled")
          s.known++;
        if (hasExecutionError(record)) s.errors++;
        s.updatedAt = Math.max(s.updatedAt, record.endedAt ?? record.at);
      }
      for (const [id, session] of this.sessions)
        for (const record of session.records) this.rememberJob(id, record);
      for (const [id, session] of this.sessions)
        for (const record of session.records) this.describeJob(id, record);
    } catch {
      this.historyWarning = "historyReadFailed";
    }
  }
  historyWarning = null;
  sessions = /* @__PURE__ */ new Map();
  jobOrigins = /* @__PURE__ */ new Map();
  pending = /* @__PURE__ */ new Map();
  parseObject(text) {
    try {
      const value = JSON.parse(text);
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch {
      return {};
    }
  }
  rememberJob(sessionId, record) {
    const result = this.parseObject(record.resultText || "");
    const id = result.jobId;
    if (result.kind !== "background" || typeof id !== "string" || !id) return;
    const key = sessionId + "\0" + id;
    const origins = this.jobOrigins.get(key) ?? [];
    if (!origins.some((item) => item.recordId === record.recordId))
      origins.push(record);
    this.jobOrigins.set(key, origins);
  }
  describeJob(sessionId, record) {
    const tool = record.tool.split(".").at(-1);
    if (tool !== "job_output" && tool !== "job_kill") return;
    const input = this.parseObject(record.operation || "");
    const id = input.job_id;
    if (typeof id !== "string" || !id) return;
    const origin = (this.jobOrigins.get(sessionId + "\0" + id) ?? []).filter((item) => item.at <= record.at).reduce((latest, item) => !latest || item.at >= latest.at ? item : latest, void 0);
    if (!origin) return;
    const verb = tool === "job_output" ? "\u67E5\u770B\u540E\u53F0\u8F93\u51FA" : "\u505C\u6B62\u540E\u53F0\u4EFB\u52A1";
    record.actionLabel = `${verb} \xB7 ${origin.actionLabel || origin.actionSummary}`;
    record.actionSummary = `${verb} \xB7 ${origin.actionSummary}`;
    const verbEn = tool === "job_output" ? "Read background output" : "Stop background job";
    record.actionLabelEn = `${verbEn} \xB7 ${origin.actionLabelEn || origin.actionSummaryEn}`;
    record.actionSummaryEn = `${verbEn} \xB7 ${origin.actionSummaryEn}`;
  }
  save(sessionId, record) {
    try {
      this.journal?.append(sessionId, record);
    } catch {
      this.historyWarning = "historyWriteFailed";
    }
  }
  detail(sessionId, recordId) {
    return this.sessions.get(sessionId)?.records.find((r) => r.recordId === recordId);
  }
  disposeSession(id) {
    for (const [key, pending] of this.pending)
      if (pending.session === this.sessions.get(id)) {
        pending.record.executionStatus = "interrupted";
        this.save(id, pending.record);
        this.pending.delete(key);
      }
    const session = this.sessions.get(id);
    if (session) {
      session.history = [];
      session.task = "";
    }
  }
  get(id) {
    let s = this.sessions.get(id);
    if (!s) {
      s = {
        task: "",
        history: [],
        records: [],
        total: 0,
        errors: 0,
        known: 0,
        updatedAt: Date.now(),
        sequence: 0
      };
    }
    this.sessions.delete(id);
    this.sessions.set(id, s);
    while (this.options.maxSessions > 0 && this.sessions.size > this.options.maxSessions) {
      const key = this.sessions.keys().next().value;
      this.remove(key);
    }
    return s;
  }
  setTask(id, text) {
    this.get(id).task = text.slice(0, 4e3);
  }
  setSession(id, header) {
    Object.assign(this.get(id), lineageFor(header));
  }
  remove(id) {
    const s = this.sessions.get(id);
    this.sessions.delete(id);
    for (const key of this.jobOrigins.keys())
      if (key.startsWith(id + "\0")) this.jobOrigins.delete(key);
    for (const [k, p] of this.pending)
      if (p.session === s) this.pending.delete(k);
  }
  before(exec) {
    const id = exec.agent?.id ?? "unbound", s = this.get(id), key = id + "\0" + exec.callId;
    if (this.pending.has(key)) return;
    if (exec.agent?.session?.header)
      Object.assign(s, lineageFor(exec.agent.session.header));
    if (exec.task !== void 0) s.task = exec.task.slice(0, 4e3);
    const candidate = {
      text: (exec.name + " " + canonical(exec.arguments)).slice(0, 4e3),
      tool: exec.name,
      role: "Agent",
      index: s.sequence++,
      error: null
    };
    const operation = displayText(exec.arguments, null);
    const record = {
      ...predict(this.model, { task: s.task, candidate, history: s.history }),
      ...recordActionFacts(exec.name, operation, displayText(s.task)),
      recordId: randomUUID(),
      agentId: exec.agent?.id ?? "",
      ...s.parentSessionId ? { parentSessionId: s.parentSessionId } : {},
      ...s.agentLabel ? { agentLabel: s.agentLabel } : {},
      modelVersion: this.model.version,
      operation,
      resultText: "",
      errorText: "",
      executionStatus: "running",
      exitCode: null,
      callId: exec.callId,
      tool: exec.name,
      at: Date.now(),
      outcome: "pending"
    };
    this.describeJob(id, record);
    s.records.push(record);
    s.total++;
    s.updatedAt = record.at;
    while (this.options.maxRecords > 0 && s.records.length > this.options.maxRecords) {
      const old = s.records.shift();
      this.pending.delete(id + "\0" + old.callId);
    }
    this.pending.set(key, { session: s, record, candidate });
    this.save(id, record);
  }
  after(callId, outcome, sessionId = "unbound", observation = "", details) {
    const key = sessionId + "\0" + callId, p = this.pending.get(key);
    if (!p) return;
    this.pending.delete(key);
    p.record.endedAt = Date.now();
    Object.assign(
      p.record,
      details ?? {
        executionStatus: outcome === "cancelled" ? "cancelled" : outcome === true ? "failed" : "returned",
        resultText: displayText(observation),
        errorText: "",
        exitCode: outcome === null || outcome === "cancelled" ? null : outcome ? 1 : 0
      }
    );
    p.record.outcome = outcome === "cancelled" ? "cancelled" : outcome === null ? "unknown" : outcome ? "error" : "ok";
    p.record.failureHint = failureHint(p.record);
    p.record.failureHintEn = failureHint(p.record, "en");
    this.rememberJob(sessionId, p.record);
    p.session.updatedAt = p.record.endedAt;
    this.save(sessionId, p.record);
    if (outcome === "cancelled") return;
    p.session.history.push(p.candidate, {
      text: observation.slice(0, 4e3),
      tool: "reply",
      role: "environment",
      index: p.session.sequence++,
      error: outcome
    });
    p.session.history = p.session.history.slice(-16);
    if (outcome !== null) p.session.known++;
    if (hasExecutionError(p.record)) p.session.errors++;
  }
  snapshot(includeDetails = false) {
    return {
      historySaved: !!this.journal && this.historyWarning === null,
      historyWarning: this.historyWarning,
      version: this.model.version,
      target: this.model.target,
      now: Date.now(),
      staleAfterMs: this.options.staleAfterMs,
      thresholds: this.model.thresholds,
      sessions: [...this.sessions].map(([id, s]) => ({
        id,
        ...s.parentSessionId ? { parentSessionId: s.parentSessionId } : {},
        ...s.agentLabel ? { agentLabel: s.agentLabel } : {},
        ...s.task ? { task: displayText(s.task, 4e3) } : {},
        total: s.total,
        errors: s.errors,
        known: s.known,
        updatedAt: s.updatedAt,
        records: s.records.map((r) => ({
          ...r,
          operation: includeDetails ? r.operation : "",
          resultText: includeDetails ? r.resultText : "",
          errorText: includeDetails ? r.errorText : "",
          reasons: [...r.reasons]
        }))
      }))
    };
  }
  clear() {
    this.sessions.clear();
    this.pending.clear();
    this.jobOrigins.clear();
  }
};
function executionDetails(result) {
  const value = result.value && typeof result.value === "object" ? result.value : {};
  const error = result.error;
  const code = error?.info?.code ?? error?.code ?? "";
  const rawExit = value.exitCode ?? value.exit_code;
  const exitCode = typeof rawExit === "number" && Number.isInteger(rawExit) ? rawExit : null;
  const cancelled = /ABORT|CANCEL|DENIED|PERMISSION|DECLINED/.test(code) || value.aborted === true;
  const failed = result.isError || exitCode !== null && exitCode !== 0 || value.timedOut === true || typeof value.signal === "string";
  return {
    exitCode,
    executionStatus: cancelled ? "cancelled" : failed ? "failed" : value.kind === "background" ? "background" : "returned",
    resultText: displayText(result.value ?? result.content ?? ""),
    errorText: failed || cancelled ? displayText({
      error: result.error,
      exitCode,
      stderr: value.stderr,
      timedOut: value.timedOut,
      signal: value.signal
    }) : ""
  };
}
function observedOutcome(result) {
  const code = result.error?.info?.code ?? "";
  if (/ABORT|CANCEL|DENIED|PERMISSION|DECLINED/.test(code)) return "cancelled";
  if (result.value && typeof result.value === "object") {
    const value = result.value;
    if (value.aborted === true) return "cancelled";
    if (value.timedOut === true || typeof value.signal === "string")
      return null;
    const exit = value.exitCode ?? value.exit_code;
    if (typeof exit === "number" && Number.isInteger(exit)) return exit !== 0;
  }
  return null;
}

// src/index.ts
import { join } from "node:path";

// src/native-api.ts
function stateFor(monitor, query) {
  if (query === null || typeof query !== "object" || Array.isArray(query) || Object.keys(query).some((key) => key !== "session" && key !== "record"))
    throw new Error("invalid state query");
  const { session, record } = query;
  if (record === void 0 && session === void 0) return monitor.snapshot();
  if (typeof session !== "string" || !session || typeof record !== "string" || !record)
    throw new Error("invalid detail query");
  const detail = monitor.detail(session, record);
  if (!detail) throw new Error("detail unavailable");
  return detail;
}
async function registerNativeApi(ctx, monitor) {
  var _state_dec, _a, _init;
  const packageName = "@deepseek-ai/dsh-typert-protocol";
  const { Remote, RemoteError, TypertRemoteService } = await import(packageName);
  class RiskSpriteRemote extends (_a = TypertRemoteService, _state_dec = [Remote("state")], _a) {
    constructor(scope) {
      super(scope, "riskSprite", { namespace: "risk-sprite" });
      __runInitializers(_init, 5, this);
    }
    state(query, signal) {
      if (this.ctx.invocation?.peer.principal.kind !== "owner")
        throw new RemoteError("remote-access/denied", "owner access required");
      signal.throwIfAborted();
      return stateFor(monitor, query);
    }
  }
  _init = __decoratorStart(_a);
  __decorateElement(_init, 1, "state", _state_dec, RiskSpriteRemote);
  __decoratorMetadata(_init, RiskSpriteRemote);
  ctx.plugin(RiskSpriteRemote);
}

// src/index.ts
var name = "risk-sprite";
var inject = ["tools", "profileContext"];
function apply(ctx, config = {}) {
  const options = {
    maxSessions: config.maxSessions ?? 0,
    maxRecords: config.maxRecords ?? 0,
    staleAfterMs: config.staleAfterMs ?? 3e4
  };
  for (const [key, value] of Object.entries(options))
    if (!Number.isInteger(value) || value < (key === "staleAfterMs" ? 1 : 0) || value > (key === "staleAfterMs" ? 36e5 : 1e6))
      throw new Error(`Invalid ${key}`);
  const model = validateModel(
    JSON.parse(
      readFileSync2(
        new URL("../models/neural/neural-model.json", import.meta.url),
        "utf8"
      )
    )
  );
  const profile = ctx.profileContext;
  const historyPath = config.historyPath ?? (profile ? join(profile.dir, "risk-sprite", "history-v1.jsonl") : void 0);
  let journal;
  if (historyPath) {
    try {
      journal = new HistoryJournal(historyPath);
    } catch (error) {
      ctx.logger.warn("risk-sprite: local history unavailable", error);
    }
  }
  const monitor = new Monitor(model, options, journal);
  ctx.effect(() => () => monitor.clear(), "risk-sprite: memory cleanup");
  ctx.on("session/created", (session) => {
    monitor.setSession(session.id, session.header);
  });
  ctx.on("session/event", (session, event) => {
    if (event.type !== "user/message" || event.data.source?.kind !== "user")
      return;
    const content = event.data.content;
    const text = typeof content === "string" ? content : content.filter((block) => block.type === "text").map((block) => block.text).join("\n");
    monitor.setTask(session.id, text);
  });
  ctx.on("session/disposed", (session) => monitor.disposeSession(session.id));
  ctx.on("tools/pre-execute", async (exec, next) => {
    try {
      monitor.before(exec);
    } catch (error) {
      ctx.logger.warn("risk-sprite: prediction unavailable", error);
    }
    return next();
  });
  ctx.on("tools/result", (exec, result) => {
    try {
      monitor.after(
        exec.callId,
        observedOutcome(result),
        exec.agent?.id,
        canonical(result.isError ? result.error : result.value).slice(0, 4e3),
        executionDetails(result)
      );
    } catch (error) {
      ctx.logger.warn("risk-sprite: result unavailable", error);
    }
  });
  ctx.inject(["typertGateway"], (scope) => registerNativeApi(scope, monitor));
  ctx.inject(["webServer", "connection"], (scope) => {
    scope.effect(
      () => scope.webServer.register({
        kind: "exact",
        path: "/risk-sprite/state",
        handler: (req, res) => {
          const connection = scope.connection;
          const admission = connection.admit?.(req);
          const rejected = admission ? "rejection" in admission ? admission.rejection : admission.peer.principal.kind === "owner" ? void 0 : 403 : connection.requestRejection ? connection.requestRejection(req) : 403;
          if (rejected !== void 0) {
            res.writeHead(rejected).end();
            return;
          }
          if (req.method !== "GET") {
            res.writeHead(405, { allow: "GET" }).end();
            return;
          }
          const url = new URL(
            req.url ?? "/risk-sprite/state",
            "http://localhost"
          );
          const recordId = url.searchParams.get("record");
          const body = recordId ? monitor.detail(url.searchParams.get("session") ?? "", recordId) : monitor.snapshot();
          if (!body) {
            res.writeHead(404).end();
            return;
          }
          res.writeHead(200, {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store",
            "x-content-type-options": "nosniff"
          }).end(JSON.stringify(body));
        }
      }),
      "risk-sprite: authenticated state route"
    );
  });
}
export {
  apply,
  inject,
  name
};
//# sourceMappingURL=index.js.map
