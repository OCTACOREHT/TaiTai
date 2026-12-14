import type { Reward } from "@/types/loyalty";

export function validRewards(rows: unknown, limit: number): rows is Reward[] {
  return (
    Array.isArray(rows) &&
    rows.length <= limit &&
    rows.every(
      (r) =>
        r &&
        Number.isInteger(r.stamp) &&
        r.stamp >= 1 &&
        r.stamp <= limit &&
        typeof r.text === "string" &&
        r.text.trim() &&
        r.text.length <= 300,
    ) &&
    new Set(rows.map((r) => r.stamp)).size === rows.length
  );
}

export function resolveRewards(
  defaults: Reward[] = [],
  overrides: Reward[] = [],
  limit = 10,
) {
  const byStamp = new Map<number, Reward>();
  for (const row of [...defaults, ...overrides]) {
    if (row.stamp <= limit) byStamp.set(row.stamp, row);
  }
  return [...byStamp.values()].sort((a, b) => a.stamp - b.stamp);
}
