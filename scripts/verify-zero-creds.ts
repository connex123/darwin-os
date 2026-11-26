import fs from "node:fs";
import path from "node:path";

const FORBIDDEN_KEY_PATTERNS = [
  /API_KEY/i,
  /SECRET/i,
  /TOKEN/i,
  /PASSWORD/i,
  /PRIVATE_KEY/i,
];

const FORBIDDEN_VALUE_PATTERNS = [
  /ghp_[A-Za-z0-9_]{10,}/,
  /github_pat_[A-Za-z0-9_]{10,}/,
  /sk-ant-[A-Za-z0-9_-]{10,}/,
  /sk-proj-[A-Za-z0-9_-]{10,}/,
  /pcsk_[A-Za-z0-9_-]{10,}/,
  /xoxb-[A-Za-z0-9_-]{10,}/,
  /Bearer\s+[A-Za-z0-9._-]{16,}/,
];

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

const findings: string[] = [];

for (const [key, value] of Object.entries(process.env)) {
  if (FORBIDDEN_KEY_PATTERNS.some((p) => p.test(key))) {
    findings.push(`Forbidden env var key: ${key}`);
  }
  if (
    typeof value === "string" &&
    FORBIDDEN_VALUE_PATTERNS.some((p) => p.test(value))
  ) {
    findings.push(`Forbidden secret token pattern in env var: ${key}`);
  }
}

const skillsDir = path.resolve(process.cwd(), "workspace/skills");
for (const filePath of walkFiles(skillsDir)) {
  const text = fs.readFileSync(filePath, "utf8");
  for (const pattern of FORBIDDEN_VALUE_PATTERNS) {
    if (pattern.test(text)) {
      findings.push(`Forbidden secret token pattern in file: ${filePath}`);
    }
  }
}

if (findings.length > 0) {
  console.error("SECURITY AUDIT FAILED:");
  for (const f of findings) console.error(" -", f);
  process.exit(1);
}

console.log(
  `ZERO CREDENTIALS VERIFIED: 0 secrets across ${Object.keys(process.env).length} env vars and ${walkFiles(skillsDir).length} skill files.`,
);
