import path from "node:path";
import { pathToFileURL } from "node:url";

async function main(): Promise<void> {
  const skillIndexPath = Bun.argv[2];
  const resultPath = process.env.DARWIN_RESULT_PATH;

  if (!skillIndexPath || !resultPath) {
    process.stderr.write("Usage: skill-runner.ts <skillIndexPath> with DARWIN_RESULT_PATH\n");
    process.exit(1);
  }

  try {
    const rawStdin = await Bun.stdin.text();
    const input = rawStdin.trim().length > 0 ? JSON.parse(rawStdin) : {};
    const moduleUrl = pathToFileURL(path.resolve(skillIndexPath)).href;
    const mod = (await import(moduleUrl)) as {
      run?: (arg: unknown) => Promise<unknown>;
    };

    if (typeof mod.run !== "function") {
      throw new Error("Skill module does not export async function run(input).");
    }

    const result = await mod.run(input);
    await Bun.write(resultPath, JSON.stringify({ ok: true, result }));
  } catch (err) {
    const message = err instanceof Error ? err.stack ?? err.message : String(err);
    await Bun.write(resultPath, JSON.stringify({ ok: false, error: message }));
    process.exit(1);
  }
}

void main();
