export type RouteStatus = "PLANNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export type RouteStop = {
  sequence: number;
  binId: number;
  binCode: string;
  zone: string;
  lat: number;
  lng: number;
  fillLevel: number;
  overflow: boolean;
  status: string;
  distanceFromPrevKm: number;
};

export type RouteSummary = {
  id: number;
  routeDate: string;
  status: RouteStatus;
  threshold: number;
  cooldownHours: number;
  startLat: number;
  startLng: number;
  totalStops: number;
  estimatedDistanceKm: number;
  estimatedTimeMin: number;
  createdAt: string;
};

export type RouteDetail = RouteSummary & {
  stops: RouteStop[];
};

export type RouteGenerateRequest = {
  date?: string; // YYYY-MM-DD
  threshold?: number;
  cooldownHours?: number;
  excludeStale?: boolean;
  startLat?: number;
  startLng?: number;
  maxStops?: number;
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

export function generateRoute(payload: RouteGenerateRequest): Promise<RouteDetail> {
  return http<RouteDetail>(`${API}/api/routes/generate`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listRoutes(date?: string): Promise<RouteSummary[]> {
  const q = date ? `?date=${encodeURIComponent(date)}` : "";
  return http<RouteSummary[]>(`${API}/api/routes${q}`);
}

export function getRoute(id: number): Promise<RouteDetail> {
  return http<RouteDetail>(`${API}/api/routes/${id}`);
}
