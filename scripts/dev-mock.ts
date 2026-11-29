import fs from "node:fs";
import path from "node:path";
import { createDarwinServer } from "../packages/core/src/server.ts";

process.env.CONNECTOR_TEST_MODE = "mock";

const repoRoot = path.resolve(import.meta.dir, "..");
const webIndex = path.join(repoRoot, "apps/web/dist/index.html");

if (!fs.existsSync(webIndex)) {
  console.log("[darwin] Building Mission Control UI (apps/web/dist not found)...");
  const build = Bun.spawnSync(["bun", "run", "--filter", "@darwin/web", "build"], {
    cwd: repoRoot,
    stdout: "inherit",
    stderr: "inherit",
    env: process.env,
  });
  if (build.exitCode !== 0) {
    process.exit(build.exitCode ?? 1);
  }
}

const handle = createDarwinServer();

console.log("");
console.log("  Darwin OS — Local Mock Sandbox");
console.log(`  Mission Control : ${handle.url}`);
console.log(`  Connector Proxy : ${handle.proxyUrl}`);
console.log("  Mode            : MOCK SANDBOX (0 VM credentials required)");
console.log("");

const shutdown = () => {
  handle.stop();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
