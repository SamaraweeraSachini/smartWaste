import type { BinStatus } from "../api/bins";

export function statusToColor(status: BinStatus) {
  switch (status) {
    case "NORMAL":
      return "#2e7d32"; // green
    case "NEAR_FULL":
      return "#f9a825"; // yellow
    case "FULL":
      return "#ef6c00"; // orange
    case "OVERFLOW":
      return "#c62828"; // red
    case "STALE":
      return "#546e7a"; // gray
  }
}