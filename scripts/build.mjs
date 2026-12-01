import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const clientSrc = path.join(root, "src", "client");
const clientDist = path.join(root, "dist", "client");
const docsDist = path.join(root, "docs");
const serverEntry = path.join(root, "src", "server", "index.mjs");
const serverOut = path.join(root, "dist", "server", "index.cjs");

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(srcPath, destPath);
    else fs.copyFileSync(srcPath, destPath);
  }
}

copyDir(clientSrc, clientDist);
copyDir(clientSrc, docsDist);
console.log("[build] Copied client assets -> dist/client and docs/");

try {
  const esbuild = await import("esbuild");
  fs.mkdirSync(path.dirname(serverOut), { recursive: true });
  await esbuild.build({
    entryPoints: [serverEntry],
    bundle: true,
    platform: "node",
    target: "node22",
    format: "cjs",
    outfile: serverOut,
    sourcemap: false,
    minify: false
  });
  console.log("[build] Bundled Devvit Web server -> dist/server/index.cjs");
} catch (err) {
  if (err && err.code === "ERR_MODULE_NOT_FOUND") {
    console.warn("[build] esbuild is not installed yet. Run `npm install` before `npm run deploy`.");
  } else {
    throw err;
  }
}
