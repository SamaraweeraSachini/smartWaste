export type BinType =
  | "GENERAL"
  | "RECYCLING"
  | "ORGANIC"
  | "GLASS"
  | "PAPER"
  | "PLASTIC"
  | "OTHER";

export type BinStatus = "NORMAL" | "NEAR_FULL" | "FULL" | "OVERFLOW" | "STALE";

export type Bin = {
  id: number;
  code: string;
  latitude: number;
  longitude: number;
  zone: string;
  capacityLiters: number;
  type: BinType;
  enabled: boolean;

  // ✅ STEP 4
  simPaused: boolean;

  fillLevel: number;
  overflow: boolean;

  lastSensorAt: string | null;
  lastCollectedAt: string | null;
  lastOverflowAt: string | null;

  status: BinStatus;
};

const API = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";

async function http<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
    ...options,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText} - ${text}`);
  }

  return res.json();
}

export function listBins(): Promise<Bin[]> {
  return http<Bin[]>(`${API}/api/bins`);
}

export function createBin(
  payload: Omit<
    Bin,
    | "id"
    | "simPaused"
    | "fillLevel"
    | "overflow"
    | "lastSensorAt"
    | "lastCollectedAt"
    | "lastOverflowAt"
    | "status"
  >
) {
  return http<Bin>(`${API}/api/bins`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateBin(
  id: number,
  payload: Omit<
    Bin,
    | "id"
    | "simPaused"
    | "fillLevel"
    | "overflow"
    | "lastSensorAt"
    | "lastCollectedAt"
    | "lastOverflowAt"
    | "status"
  >
) {
  return http<Bin>(`${API}/api/bins/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function setBinEnabled(id: number, value: boolean) {
  return http<Bin>(`${API}/api/bins/${id}/enabled?value=${value}`, {
    method: "PATCH",
  });
}

export function updateBinSensor(id: number, fillLevel: number) {
  return http<Bin>(`${API}/api/bins/${id}/sensor`, {
    method: "PATCH",
    body: JSON.stringify({ fillLevel }),
  });
}

export function setBinOverflow(id: number, value: boolean) {
  return http<Bin>(`${API}/api/bins/${id}/overflow?value=${value}`, {
    method: "PATCH",
  });
}

// ✅ STEP 4: pause/resume simulator per bin
export function setBinSimPaused(id: number, value: boolean) {
  return http<Bin>(`${API}/api/bins/${id}/sim-paused?value=${value}`, {
    method: "PATCH",
  });
}