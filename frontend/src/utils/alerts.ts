import type { Bin } from "../api/bins";

export type AlertLevel = "CRITICAL" | "WARNING";

export type BinAlert = {
  level: AlertLevel;
  binId: number;
  code: string;
  zone: string;
  message: string;
};

export function buildAlerts(bins: Bin[]): BinAlert[] {
  const alerts: BinAlert[] = [];

  for (const b of bins) {
    if (!b.enabled) continue; // usually ignore disabled ones

    if (b.status === "OVERFLOW") {
      alerts.push({
        level: "CRITICAL",
        binId: b.id,
        code: b.code,
        zone: b.zone,
        message: `Overflow detected (fill ${b.fillLevel}%)`,
      });
      continue;
    }

    if (b.status === "FULL") {
      alerts.push({
        level: "WARNING",
        binId: b.id,
        code: b.code,
        zone: b.zone,
        message: `Bin is full (fill ${b.fillLevel}%)`,
      });
      continue;
    }

    if (b.status === "STALE") {
      alerts.push({
        level: "WARNING",
        binId: b.id,
        code: b.code,
        zone: b.zone,
        message: `No sensor update recently`,
      });
      continue;
    }

    if (b.status === "NEAR_FULL") {
      alerts.push({
        level: "WARNING",
        binId: b.id,
        code: b.code,
        zone: b.zone,
        message: `Near full (fill ${b.fillLevel}%)`,
      });
    }
  }

  // Sort: CRITICAL first, then warning. Also highest fill first.
  alerts.sort((a, c) => {
    if (a.level !== c.level) return a.level === "CRITICAL" ? -1 : 1;
    return 0;
  });

  return alerts;
}