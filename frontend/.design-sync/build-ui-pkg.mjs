// Builds src/components/ui into a local package the design-sync converter can consume:
//   .design-sync/.cache/nm/creatordesk-ui/{package.json, dist/index.js, dist/*.d.ts}
// plus symlinks to react/react-dom/next so the converter resolves them from the same node_modules.
// Only the design bundle swaps next/link + next/navigation for shims (.design-sync/shims); app code is untouched.
import { build } from "../.ds-sync/node_modules/esbuild/lib/main.js";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, symlinkSync, writeFileSync, existsSync, cpSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const nm = resolve(root, ".design-sync/.cache/nm");
const pkg = resolve(nm, "creatordesk-ui");
rmSync(pkg, { recursive: true, force: true });
mkdirSync(resolve(pkg, "dist"), { recursive: true });

await build({
  entryPoints: [resolve(root, "src/components/ui/index.ts")],
  outfile: resolve(pkg, "dist/index.js"),
  bundle: true, format: "esm", platform: "browser", target: "es2020", jsx: "automatic",
  tsconfig: resolve(root, "tsconfig.json"),
  external: ["react", "react-dom", "react/jsx-runtime"],
  alias: { "next/link": resolve(root, ".design-sync/shims/next-link.tsx"), "next/navigation": resolve(root, ".design-sync/shims/next-navigation.ts"), "@/api/send-files": resolve(root, ".design-sync/shims/send-files.ts") },
  logLevel: "warning",
});

const tsc = resolve(root, ".design-sync/.cache/tsconfig.ui.json");
writeFileSync(tsc, JSON.stringify({
  extends: "../../tsconfig.json",
  compilerOptions: { noEmit: false, emitDeclarationOnly: true, declaration: true, declarationDir: "./nm/creatordesk-ui/dist", rootDir: "../../src", incremental: false, skipLibCheck: true },
  include: ["../../src/components/ui/**/*.ts", "../../src/components/ui/**/*.tsx"],
}, null, 2));
execFileSync(resolve(root, "node_modules/.bin/tsc"), ["-p", tsc], { stdio: "inherit" });

writeFileSync(resolve(pkg, "package.json"), JSON.stringify({ name: "creatordesk-ui", version: "0.1.0", type: "module", module: "dist/index.js", main: "dist/index.js", types: "dist/components/ui/index.d.ts", peerDependencies: { react: "^19", "react-dom": "^19" } }, null, 2));
// Ship the kit's styles inside the package too (cfg.cssEntry points here).
mkdirSync(resolve(pkg, "styles"), { recursive: true });
cpSync(resolve(root, "src/styles/tokens.css"), resolve(pkg, "styles/tokens.css"));
cpSync(resolve(root, "src/styles/ui.css"), resolve(pkg, "styles/ui.css"));
for (const dep of ["react", "react-dom", "next", "@types"]) {
  const link = resolve(nm, dep);
  if (!existsSync(link)) symlinkSync(resolve(root, "node_modules", dep), link);
}
console.log("built", pkg);
