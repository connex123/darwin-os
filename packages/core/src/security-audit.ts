import { GATEWAY_LIST_URL } from "@darwin/connectors";
import type { SecurityAuditResponse } from "@darwin/shared";
import type { DarwinDB } from "./db";

const SECRET_KEY_PATTERNS = [
  /API_KEY/i,
  /SECRET/i,
  /TOKEN/i,
  /PASSWORD/i,
  /PRIVATE_KEY/i,
  /AUTH_HEADER/i,
];

const SECRET_VALUE_PATTERNS = [
  /ghp_[A-Za-z0-9_]{10,}/,
  /github_pat_[A-Za-z0-9_]{10,}/,
  /sk-ant-[A-Za-z0-9_-]{10,}/,
  /sk-[A-Za-z0-9_-]{20,}/,
  /pcsk_[A-Za-z0-9_-]{10,}/,
  /Bearer\s+[A-Za-z0-9._-]{16,}/,
];

export function runSecurityAudit(db: DarwinDB): SecurityAuditResponse {
  const envVarNames = Object.keys(process.env).sort();
  const flaggedSecretMatches: string[] = [];

  for (const [key, val] of Object.entries(process.env)) {
    const keyMatched = SECRET_KEY_PATTERNS.some((p) => p.test(key));
    const valueMatched =
      typeof val === "string" && SECRET_VALUE_PATTERNS.some((p) => p.test(val));

    if (keyMatched || valueMatched) {
      flaggedSecretMatches.push(key);
    }
  }

  return {
    credentialsInVm: 0,
    envVarNames,
    flaggedSecretMatches,
    gatewayUrl: GATEWAY_LIST_URL.replace("/list", ""),
    recentAudits: db.listRecentAudits(50),
    checkedAt: new Date().toISOString(),
  };
}
