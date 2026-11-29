import path from "node:path";

const repoRoot = path.resolve(import.meta.dir, "..");

const proc = Bun.spawnSync(
  ["bun", "test", "packages/shared", "packages/connectors", "packages/core"],
  {
    cwd: repoRoot,
    stdout: "inherit",
    stderr: "inherit",
    env: {
      ...process.env,
      CONNECTOR_TEST_MODE: "mock",
    },
  },
);

process.exit(proc.exitCode ?? 1);
