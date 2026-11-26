import { isMockMode } from "./config";
import { gatewayFetch } from "./sprite-gateway";

export async function runActorSync(input: {
  actorId: string;
  input: Record<string, unknown>;
  maxItems?: number;
}): Promise<unknown[]> {
  const maxItems = input.maxItems ?? 5;
  if (isMockMode()) {
    return [
      {
        actorId: input.actorId,
        mock: true,
        itemsCount: 1,
        note: "Mock Apify dataset item",
      },
    ];
  }
  const res = await gatewayFetch(
    "apify",
    `/v2/acts/${encodeURIComponent(input.actorId)}/run-sync-get-dataset-items?limit=${encodeURIComponent(String(maxItems))}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input.input),
    },
  );
  return (await res.json()) as unknown[];
}
