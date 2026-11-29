import {
  box,
  DARWIN_PINECONE_INDEX,
  github,
  pinecone,
} from "../packages/connectors/src/index.ts";

const DEMO_REPO_NAME = process.env.DARWIN_DEMO_REPO ?? "darwin-demo-app";
const DEMO_BOX_FOLDER = process.env.DARWIN_DEMO_BOX_FOLDER ?? "Darwin Specs";

const DEMO_ISSUES: Array<{ title: string; body: string; labels: string[] }> = [
  {
    title: "Support legacy session cookies for web dashboard login",
    body: "Keep HTTP cookie-based session tokens enabled for all dashboard routes in v1.",
    labels: ["auth", "high-priority"],
  },
  {
    title: "Charge flat $49/mo enterprise seat rate at checkout",
    body: "Enterprise checkout currently bills a fixed $49/mo per seat with no usage metering.",
    labels: ["billing", "high-priority"],
  },
  {
    title: "Verify inbound webhooks with legacy HMAC-SHA1 header",
    body: "Webhook receiver validates X-Signature-SHA1 only without timestamp replay window.",
    labels: ["security", "high-priority"],
  },
  {
    title: "Add CSV export button to weekly team summary",
    body: "Users requested downloadable CSV reports from the weekly metrics table.",
    labels: ["feature", "medium-priority"],
  },
  {
    title: "Tune frosted daylight border contrast on telemetry feed cards",
    body: "Minor CSS refinement for 1080p screen capture legibility.",
    labels: ["ui", "low-priority"],
  },
  {
    title: "Document Sprite checkpoint rollback flow in onboarding README",
    body: "Add steps showing `sprite-env checkpoints create` before running untrusted code.",
    labels: ["docs", "medium-priority"],
  },
];

const DEMO_BOX_FILES: Array<{ name: string; content: string }> = [
  {
    name: "auth-spec.md",
    content: `# Auth Architecture Spec v2 (Approved Nov 2026)
- PRIORITY: HIGH
- Owner: Security & Platform
- Decision: Legacy session cookies are DEPRECATED and MUST be removed before GA.
- All dashboard and API clients must authenticate exclusively using short-lived OIDC JWT bearer tokens.
- Zero long-lived credentials may reside inside Sprite VM environments.
`,
  },
  {
    name: "billing-v2.md",
    content: `# Billing v2 Pricing & Metering Spec
- PRIORITY: HIGH
- Effective Date: Dec 1, 2026
- Decision: Flat $49/mo per-seat enterprise pricing is RETIRED.
- New model: $29/mo platform base + metered compute/token usage reported hourly.
`,
  },
  {
    name: "webhook-migration.md",
    content: `# Webhook Security Migration Spec
- PRIORITY: HIGH
- Legacy HMAC-SHA1 (X-Signature-SHA1) verification is DEPRECATED due to collision risk.
- All webhook endpoints must upgrade to Ed25519 signatures (X-Signature-Ed25519) with a 300s timestamp replay guard.
`,
  },
  {
    name: "q4-roadmap.md",
    content: `# Q4 2026 Engineering Roadmap
- PRIORITY: MEDIUM
- Milestone 1: Darwin Self-Evolving OS on Fly Sprites (Target: Nov 29)
- Milestone 2: Night Shift Autonomous Triage & 1-Click Approval Queue
- Milestone 3: Live Connector Audit Drawer & Pinecone Procedural Recall
`,
  },
  {
    name: "ops-notes-nov.txt",
    content: `Engineering Standup Notes - Nov 25, 2026
- PRIORITY: LOW
- Confirmed Sprite cold-wake recovery preserves SQLite + /workspace/skills state.
- Action item: clean up stale v1 session cookie & flat $49/mo billing issues on GitHub before launch.
`,
  },
];

async function seed(): Promise<void> {
  console.log("1/3 Ensuring Pinecone index:", DARWIN_PINECONE_INDEX);
  await pinecone.ensureIndex(DARWIN_PINECONE_INDEX);
  const stats = await pinecone.describeIndexStats(DARWIN_PINECONE_INDEX);
  console.log(`  ✓ Pinecone ready (vectors=${stats.totalVectorCount})`);

  console.log("2/3 Seeding GitHub demo repository:", DEMO_REPO_NAME);
  const user = await github.getAuthenticatedUser();
  const repos = await github.listRepos({ limit: 50 });
  let repo = repos.find((r) => r.name === DEMO_REPO_NAME);
  if (!repo) {
    repo = await github.createRepo({
      name: DEMO_REPO_NAME,
      description:
        "Darwin OS Hacksgiving demo workspace (issues intentionally have drift vs Box specs)",
      isPrivate: false,
    });
    console.log(`  ✓ Created repo ${repo.full_name}`);
    await new Promise((r) => setTimeout(r, 1500));
  } else {
    console.log(`  ✓ Repo already exists: ${repo.full_name}`);
  }

  const existingIssues = await github.listIssues({
    owner: user.login,
    repo: DEMO_REPO_NAME,
    state: "all",
  });
  const existingTitles = new Set(existingIssues.map((i) => i.title.trim()));

  for (const issue of DEMO_ISSUES) {
    if (existingTitles.has(issue.title)) {
      console.log(`  - Issue exists: "${issue.title}"`);
      continue;
    }
    const created = await github.createIssue({
      owner: user.login,
      repo: DEMO_REPO_NAME,
      title: issue.title,
      body: issue.body,
      labels: issue.labels,
    });
    console.log(`  ✓ Created issue #${created.number}: "${created.title}"`);
  }

  console.log("3/3 Seeding Box specs folder:", DEMO_BOX_FOLDER);
  const rootItems = await box.listFolder({ folderId: "0" });
  let folder = rootItems.find(
    (entry) => entry.type === "folder" && entry.name === DEMO_BOX_FOLDER,
  );
  if (!folder) {
    folder = await box.createFolder({ name: DEMO_BOX_FOLDER, parentId: "0" });
    console.log(`  ✓ Created Box folder "${DEMO_BOX_FOLDER}" (${folder.id})`);
  } else {
    console.log(`  ✓ Box folder exists "${DEMO_BOX_FOLDER}" (${folder.id})`);
  }

  const folderItems = await box.listFolder({ folderId: folder.id });
  const existingNames = new Set(folderItems.map((entry) => entry.name));

  for (const doc of DEMO_BOX_FILES) {
    if (existingNames.has(doc.name)) {
      console.log(`  - Box doc exists: ${doc.name}`);
      continue;
    }
    const uploaded = await box.uploadTextFile({
      folderId: folder.id,
      fileName: doc.name,
      content: doc.content,
    });
    console.log(`  ✓ Uploaded Box doc ${uploaded.name} (${uploaded.id})`);
  }

  console.log("Demo workspace seed completed cleanly!");
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
