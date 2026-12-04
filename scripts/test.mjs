import { build } from "esbuild";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const dir = await mkdtemp(join(tmpdir(), "dsh-risk-test-"));
try {
  await build({
    entryPoints: [join(import.meta.dirname, "../tests/risk.test.ts")],
    outfile: join(dir, "risk.test.mjs"),
    bundle: true,
    platform: "node",
    format: "esm",
    target: "es2023",
  });
  const result = spawnSync(
    process.execPath,
    ["--test", join(dir, "risk.test.mjs")],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        DSH_MODEL: join(
          import.meta.dirname,
          "../models/neural/neural-model.json",
        ),
      },
    },
  );
  process.exitCode = result.status ?? 1;
} finally {
  await rm(dir, { recursive: true, force: true });
}
