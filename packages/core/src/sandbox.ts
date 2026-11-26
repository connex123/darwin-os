import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface SafetyCheckResult {
  safe: boolean;
  violations: string[];
}

export interface ExecutionOutcome {
  ok: boolean;
  summary: string;
  data: unknown;
  logs: string;
  error: string | null;
}

const FORBIDDEN_RULES: Array<{ label: string; pattern: RegExp }> = [
  {
    label: "Forbidden Node/Bun filesystem or subprocess import",
    pattern: /from\s+["'](?:node:)?(?:fs|fs\/promises|child_process|net|dgram|tls|cluster|worker_threads)["']/,
  },
  {
    label: "Dynamic require() is disallowed in skills",
    pattern: /\brequire\s*\(/,
  },
  {
    label: "eval() is disallowed in skills",
    pattern: /\beval\s*\(/,
  },
  {
    label: "new Function() is disallowed in skills",
    pattern: /\bnew\s+Function\b/,
  },
  {
    label: "Direct Bun.spawn/Bun.write is disallowed in skills",
    pattern: /\bBun\.(?:spawn|spawnSync|write)\b/,
  },
  {
    label: "Direct external API URL bypassed DARWIN_GATEWAY_URL",
    pattern: /https?:\/\/(?:api\.github\.com|api\.box\.com|upload\.box\.com|api\.anthropic\.com|api\.pinecone\.io|api\.sprites\.dev)/i,
  },
];

export function staticSafetyCheck(code: string): SafetyCheckResult {
  const violations: string[] = [];
  for (const rule of FORBIDDEN_RULES) {
    if (rule.pattern.test(code)) {
      violations.push(rule.label);
    }
  }
  return {
    safe: violations.length === 0,
    violations,
  };
}

function buildStrippedEnv(extra: Record<string, string>): Record<string, string> {
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    ...extra,
  };
  // Windows Bun child processes require SystemRoot/TEMP to resolve WinSock/tmpdir
  if (process.platform === "win32") {
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    if (process.env.WINDIR) env.WINDIR = process.env.WINDIR;
    if (process.env.TEMP) env.TEMP = process.env.TEMP;
    if (process.env.TMP) env.TMP = process.env.TMP;
  }
  return env;
}

function findAncestorPath(startDir: string, relTarget: string): string | null {
  let cur = path.resolve(startDir);
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(cur, relTarget);
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return null;
}

export async function typecheckSkill(
  skillDir: string,
  baseSkillTsConfigPath: string,
): Promise<{ ok: boolean; output: string }> {
  const checkConfigPath = path.join(skillDir, "tsconfig.check.json");
  const relExtends = path
    .relative(skillDir, baseSkillTsConfigPath)
    .replace(/\\/g, "/");
  const typesRoot =
    findAncestorPath(skillDir, path.join("node_modules", "@types")) ??
    findAncestorPath(import.meta.dir, path.join("node_modules", "@types")) ??
    findAncestorPath(process.cwd(), path.join("node_modules", "@types"));

  const config = {
    extends: relExtends.startsWith(".") ? relExtends : `./${relExtends}`,
    compilerOptions: {
      lib: ["ES2022", "DOM"],
      skipLibCheck: true,
      types: ["bun"],
      ...(typesRoot ? { typeRoots: [typesRoot.replace(/\\/g, "/")] } : {}),
    },
    include: ["./index.ts", "./index.test.ts"],
  };

  fs.writeFileSync(checkConfigPath, JSON.stringify(config, null, 2), "utf8");

  try {
    const tscJs =
      findAncestorPath(skillDir, path.join("node_modules", "typescript", "bin", "tsc")) ??
      findAncestorPath(import.meta.dir, path.join("node_modules", "typescript", "bin", "tsc")) ??
      findAncestorPath(process.cwd(), path.join("node_modules", "typescript", "bin", "tsc"));
    const cmd = tscJs
      ? [process.execPath, tscJs, "--noEmit", "-p", checkConfigPath]
      : ["bunx", "tsc", "--noEmit", "-p", checkConfigPath];

    const proc = Bun.spawn(cmd, {
      cwd: skillDir,
      stdout: "pipe",
      stderr: "pipe",
      env: buildStrippedEnv({}),
    });

    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);

    return {
      ok: exitCode === 0,
      output: `${stdout}\n${stderr}`.trim(),
    };
  } finally {
    fs.rmSync(checkConfigPath, { force: true });
  }
}

export async function runSkillTests(
  skillDir: string,
  runId: string,
  gatewayUrl: string,
): Promise<{ ok: boolean; output: string }> {
  const testFile = path.join(skillDir, "index.test.ts");
  const proc = Bun.spawn([process.execPath, "test", testFile], {
    cwd: skillDir,
    stdout: "pipe",
    stderr: "pipe",
    env: buildStrippedEnv({
      DARWIN_GATEWAY_URL: gatewayUrl,
      DARWIN_RUN_ID: runId,
      DARWIN_DRY_RUN: "true",
    }),
  });

  const timer = setTimeout(() => {
    proc.kill();
  }, 20_000);

  try {
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    return {
      ok: exitCode === 0,
      output: `${stdout}\n${stderr}`.trim(),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function executeSkill(
  skillDir: string,
  input: unknown,
  opts: {
    runId: string;
    dryRun: boolean;
    gatewayUrl: string;
    timeoutMs?: number;
  },
): Promise<ExecutionOutcome> {
  const indexPath = path.join(skillDir, "index.ts");
  const runnerPath = path.resolve(import.meta.dir, "skill-runner.ts");
  const resultPath = path.join(
    os.tmpdir(),
    `darwin-result-${opts.runId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`,
  );

  const timeoutMs = opts.timeoutMs ?? 25_000;
  const proc = Bun.spawn([process.execPath, "run", runnerPath, indexPath], {
    cwd: skillDir,
    stdin: new Blob([JSON.stringify(input ?? {})]),
    stdout: "pipe",
    stderr: "pipe",
    env: buildStrippedEnv({
      DARWIN_GATEWAY_URL: opts.gatewayUrl,
      DARWIN_RUN_ID: opts.runId,
      DARWIN_DRY_RUN: opts.dryRun ? "true" : "false",
      DARWIN_RESULT_PATH: resultPath,
    }),
  });

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    proc.kill();
  }, timeoutMs);

  try {
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    const logs = `${stdout}\n${stderr}`.trim();

    if (timedOut) {
      return {
        ok: false,
        summary: "Skill execution timed out.",
        data: null,
        logs,
        error: `Timed out after ${timeoutMs}ms`,
      };
    }

    if (!fs.existsSync(resultPath)) {
      return {
        ok: false,
        summary: "Skill exited without writing result.",
        data: null,
        logs,
        error: logs || `Process exited with code ${exitCode}`,
      };
    }

    const raw = fs.readFileSync(resultPath, "utf8");
    const parsed = JSON.parse(raw) as {
      ok: boolean;
      result?: { summary?: string; data?: unknown };
      error?: string;
    };

    if (!parsed.ok) {
      return {
        ok: false,
        summary: "Skill threw an execution error.",
        data: null,
        logs,
        error: parsed.error ?? "Unknown error",
      };
    }

    return {
      ok: true,
      summary: parsed.result?.summary ?? "Skill executed successfully.",
      data: parsed.result?.data ?? parsed.result ?? null,
      logs,
      error: null,
    };
  } finally {
    clearTimeout(timer);
    fs.rmSync(resultPath, { force: true });
  }
}
