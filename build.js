// Puts everything the app loads in `dist`. With `--watch`, does it again at each change.
import { watch } from "node:fs";
import { cp, rm } from "node:fs/promises";
import { build, context } from "esbuild";

const logic = {
  entryPoints: ["src/main.ts"],
  outfile: "dist/main.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
};
const panel = {
  entryPoints: { panel: "src/panel/panel.ts", style: "src/panel/style.css" },
  outdir: "dist/web",
  bundle: true,
  format: "esm",
  target: "es2023",
  loader: { ".woff2": "file", ".woff": "empty" },
  // The app gives pages its own copy of the SDK.
  alias: { "@bakingcore/sdk": "/sdk.js" },
  external: ["/sdk.js"],
};
const copy = () => cp("web", "dist/web", { recursive: true });

await rm("dist", { recursive: true, force: true });
await Promise.all([logic, panel].map((options) => build(options)));
await copy();

if (process.argv.includes("--watch")) {
  for (const options of [logic, panel]) {
    await (await context({ ...options, logLevel: "info" })).watch();
  }
  watch("web", { recursive: true }, () => void copy().catch(console.error));
}
