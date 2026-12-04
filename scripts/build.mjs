import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const shared = {
  absWorkingDir: root,
  bundle: true,
  sourcemap: true,
  target: "es2023",
  jsx: "automatic",
  logLevel: "info",
};
await build({
  ...shared,
  entryPoints: ["src/index.ts"],
  outfile: "lib/index.js",
  format: "esm",
  platform: "node",
  packages: "external",
});
await build({
  ...shared,
  entryPoints: ["src/client.tsx"],
  outfile: "lib/client.js",
  format: "cjs",
  platform: "browser",
  packages: "external",
  loader: { ".css": "text", ".webm": "dataurl", ".png": "dataurl" },
  banner: {
    js: 'window.__ModuleLoader__.load({id:"dsh-risk-sprite",factory:(require)=>{var module={exports:{}};var exports=module.exports;',
  },
  footer: { js: "return module.exports;}});" },
});
if (process.argv.includes("--demo")) {
  const demo = await build({
    ...shared,
    entryPoints: ["src/demo.tsx"],
    write: false,
    format: "iife",
    platform: "browser",
    loader: { ".css": "text", ".webm": "dataurl", ".png": "dataurl" },
    sourcemap: false,
  });
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Blue Whale · Open-source English preview</title></head><body><div id="app"></div><script>${demo.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script></body></html>`;
  const target = path.join(root, "..", "risk-sprite-preview-en.html");
  fs.writeFileSync(target, html);
  console.log(`Preview: ${target}`);
}
