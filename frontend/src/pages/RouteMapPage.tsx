import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { MapContainer, TileLayer, Polyline, Popup, Marker } from "react-leaflet";
import type { LatLngExpression } from "leaflet";
import L from "leaflet";

type BinStatus = "NORMAL" | "NEAR_FULL" | "FULL" | "OVERFLOW" | "STALE";
type ExclusionReason =
  | "DISABLED"
  | "BELOW_THRESHOLD"
  | "COOLDOWN"
  | "STALE_EXCLUDED"
  | "CAPACITY_LIMIT";

type IncludedBin = {
  binId: number;
  binCode: string;
  zone: string;
  lat: number;
  lng: number;
  fillLevel: number;
  overflow: boolean;
  status: BinStatus;
};

type ExcludedBin = IncludedBin & {
  reason: ExclusionReason;
};

type RouteStop = {
  sequence: number;
  binId: number;
  binCode: string;
  zone: string;
  lat: number;
  lng: number;
  fillLevel: number;
  overflow: boolean;
  status: BinStatus;
  distanceFromPrevKm: number;
};

type RouteDetail = {
  id: number;
  routeDate: string;
  status: "PLANNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  threshold: number;
  cooldownHours: number;
  startLat: number;
  startLng: number;
  totalStops: number;
  estimatedDistanceKm: number | null;
  estimatedTimeMin: number | null;
  createdAt: string | null;
  stops: RouteStop[];

  includedBins: IncludedBin[];
  excludedBins: ExcludedBin[];

  // optional (won't break if missing)
  assignedDriverId?: number | null;
  truckCapacityLiters?: number | null;
};

const API = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";

/**
 * Public OSRM demo server. Great for demos.
 * (Has rate limits; we also have a fallback polyline if OSRM fails.)
 */
const OSRM_BASE = "https://router.project-osrm.org";

async function http<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
    ...options,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText} - ${text}`);
  }

  const text = await res.text();
  return (text ? (JSON.parse(text) as T) : (undefined as unknown as T));
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  return "Something went wrong";
}

function pinColorForIncluded(b: IncludedBin): string {
  if (b.overflow || b.status === "OVERFLOW") return "#c62828";
  if (b.status === "FULL") return "#ef6c00";
  if (b.status === "NEAR_FULL") return "#f9a825";
  if (b.status === "STALE") return "#546e7a";
  return "#2e7d32";
}

function pinIcon(color: string) {
  return L.divIcon({
    className: "",
    html: `<div style="
      width:14px;height:14px;border-radius:999px;
      background:${color};
      border:2px solid white;
      box-shadow:0 0 0 2px rgba(0,0,0,.25);
    "></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

function reasonLabel(r: ExclusionReason): string {
  switch (r) {
    case "DISABLED":
      return "Disabled";
    case "BELOW_THRESHOLD":
      return "Below threshold";
    case "COOLDOWN":
      return "Recently collected (cooldown)";
    case "STALE_EXCLUDED":
      return "Stale (no recent sensor)";
    case "CAPACITY_LIMIT":
      return "Skipped due to truck capacity limit";
  }
}

/**
 * OSRM response typing (minimal)
 */
type OsrmRouteResponse = {
  code: string;
  routes: Array<{
    geometry: {
      type: "LineString";
      coordinates: Array<[number, number]>; // [lng, lat]
    };
    distance: number;
    duration: number;
  }>;
};

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export default function RouteMapPage() {
  const params = useParams();
  const routeId = Number(params.id);

  const [route, setRoute] = useState<RouteDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Road-following polyline from OSRM (fallback to straight line if empty)
  const [roadPath, setRoadPath] = useState<LatLngExpression[]>([]);
  const [routingNote, setRoutingNote] = useState<string>("");

  const load = useCallback(async () => {
    if (!Number.isFinite(routeId)) return;
    setError("");
    setLoading(true);
    try {
      const data = await http<RouteDetail>(`${API}/api/routes/${routeId}`);
      setRoute(data);
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [routeId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Straight-line fallback path (start -> ordered stops)
  const straightPath = useMemo<LatLngExpression[]>(() => {
    if (!route) return [];
    const pts: LatLngExpression[] = [];
    pts.push([route.startLat, route.startLng]);
    for (const s of route.stops ?? []) {
      pts.push([s.lat, s.lng]);
    }
    return pts;
  }, [route]);

  const center = useMemo<LatLngExpression>(() => {
    if (route?.stops?.length) return [route.stops[0].lat, route.stops[0].lng];
    if (route) return [route.startLat, route.startLng];
    return [6.9271, 79.8612];
  }, [route]);

  const endPoint = useMemo<LatLngExpression | null>(() => {
    if (!route?.stops?.length) return null;
    const last = route.stops[route.stops.length - 1];
    return [last.lat, last.lng];
  }, [route]);

  /**
   * Fetch a road-following polyline using OSRM.
   * - OSRM supports up to ~100 coordinates per request on public server; we chunk to be safe.
   * - If it fails, we fall back to straightPath (no crash).
   */
  const buildRoadPolyline = useCallback(async (r: RouteDetail, signal: AbortSignal) => {
    setRoutingNote("");
    setRoadPath([]);

    // Need at least 2 points to route
    const points: Array<[number, number]> = [];
    points.push([r.startLng, r.startLat]);
    for (const s of r.stops ?? []) {
      points.push([s.lng, s.lat]);
    }
    if (points.length < 2) {
      setRoutingNote("Not enough stops to draw a route.");
      return;
    }

    // OSRM wants: lng,lat;lng,lat;...
    // Chunking: use overlap (last point of previous chunk as first of next) to keep line continuous.
    const maxPerRequest = 60; // safe margin
    const parts = chunk(points, maxPerRequest);

    const stitched: LatLngExpression[] = [];
    let usedOsrm = false;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];

      // Overlap continuity (except first chunk)
      const coords = i === 0 ? part : [parts[i - 1][parts[i - 1].length - 1], ...part];

      const coordStr = coords.map(([lng, lat]) => `${lng},${lat}`).join(";");
      const url = `${OSRM_BASE}/route/v1/driving/${coordStr}?overview=full&geometries=geojson&steps=false`;

      const res = await fetch(url, { signal });
      if (!res.ok) {
        throw new Error(`OSRM failed: ${res.status} ${res.statusText}`);
      }

      const data = (await res.json()) as OsrmRouteResponse;
      if (!data.routes?.length || data.code !== "Ok") {
        throw new Error("OSRM returned no route.");
      }

      const line = data.routes[0].geometry.coordinates; // [lng,lat]
      // Convert to Leaflet [lat,lng]
      const latlngs: LatLngExpression[] = line.map(([lng, lat]) => [lat, lng]);

      // Avoid duplicating the first point of each chunk when stitching
      if (stitched.length > 0 && latlngs.length > 0) {
        latlngs.shift();
      }

      stitched.push(...latlngs);
      usedOsrm = true;
    }

    if (usedOsrm && stitched.length >= 2) {
      setRoadPath(stitched);
      setRoutingNote("Road route (OSRM).");
    } else {
      setRoadPath([]);
      setRoutingNote("Straight line (fallback).");
    }
  }, []);

  // When route changes, try OSRM routing
  useEffect(() => {
    if (!route) return;

    const ac = new AbortController();

    // Fire-and-forget; do not block UI
    (async () => {
      try {
        await buildRoadPolyline(route, ac.signal);
      } catch {
        // Silent fallback
        setRoadPath([]);
        setRoutingNote("Straight line (fallback).");
      }
    })();

    return () => ac.abort();
  }, [route, buildRoadPolyline]);

  if (loading) return <div style={{ padding: 20 }}>Loading…</div>;

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ marginTop: 0 }}>Route #{routeId} — Map</h1>
          <div style={{ opacity: 0.8 }}>
            <div>Date: {route?.routeDate}</div>
            <div>Status: {route?.status}</div>
            <div>
              Stops: {route?.totalStops} • Est: {route?.estimatedDistanceKm ?? "-"} km •{" "}
              {route?.estimatedTimeMin ?? "-"} min
            </div>
            {routingNote && <div style={{ marginTop: 4, fontSize: 13 }}>{routingNote}</div>}
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button onClick={load}>Refresh</button>
          <Link to="/admin/routes">Back</Link>
        </div>
      </div>

      {error && (
        <div
          style={{
            background: "#ffe8e8",
            border: "1px solid #ffb3b3",
            padding: 12,
            borderRadius: 10,
            marginTop: 12,
          }}
        >
          <b>Error:</b> {error}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 14, marginTop: 14 }}>
        {/* MAP */}
        <div style={{ border: "1px solid #ddd", borderRadius: 14, overflow: "hidden" }}>
          <MapContainer center={center} zoom={15} style={{ height: 560, width: "100%" }}>
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

            {/* Route line: prefer OSRM road path; else straight line */}
            {roadPath.length >= 2 ? (
              <Polyline positions={roadPath} />
            ) : straightPath.length >= 2 ? (
              <Polyline positions={straightPath} />
            ) : null}

            {/* Start marker */}
            {route && (
              <Marker position={[route.startLat, route.startLng]} icon={pinIcon("#1976d2")}>
                <Popup>
                  <b>Start / Depot</b>
                  <div>
                    ({route.startLat.toFixed(4)}, {route.startLng.toFixed(4)})
                  </div>
                </Popup>
              </Marker>
            )}

            {/* End marker */}
            {endPoint && (
              <Marker position={endPoint} icon={pinIcon("#6a1b9a")}>
                <Popup>
                  <b>End</b>
                  <div>(Last stop)</div>
                </Popup>
              </Marker>
            )}

            {/* Included markers */}
            {(route?.includedBins ?? []).map((b) => (
              <Marker key={`in-${b.binId}`} position={[b.lat, b.lng]} icon={pinIcon(pinColorForIncluded(b))}>
                <Popup>
                  <b>{b.binCode}</b>
                  <div>Zone: {b.zone}</div>
                  <div>Fill: {b.fillLevel}%</div>
                  <div>Status: {b.status}</div>
                  <div>Overflow: {String(b.overflow)}</div>
                  <div style={{ marginTop: 6, opacity: 0.8 }}>(Included)</div>
                </Popup>
              </Marker>
            ))}

            {/* Excluded markers */}
            {(route?.excludedBins ?? []).map((b) => (
              <Marker key={`ex-${b.binId}`} position={[b.lat, b.lng]} icon={pinIcon("#9e9e9e")}>
                <Popup>
                  <b>{b.binCode}</b>
                  <div>Zone: {b.zone}</div>
                  <div>Fill: {b.fillLevel}%</div>
                  <div>Status: {b.status}</div>
                  <div>Overflow: {String(b.overflow)}</div>
                  <div style={{ marginTop: 6, color: "#111", fontWeight: 700 }}>
                    Excluded: {reasonLabel(b.reason)}
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>

        {/* SIDE PANEL */}
        <div style={{ border: "1px solid #ddd", borderRadius: 14, padding: 14 }}>
          <h3 style={{ marginTop: 0 }}>Included ({route?.includedBins?.length ?? 0})</h3>
          <div style={{ maxHeight: 200, overflow: "auto", borderBottom: "1px solid #eee", paddingBottom: 10 }}>
            {(route?.includedBins ?? []).map((b) => (
              <div key={`incl-${b.binId}`} style={{ padding: "6px 0", borderBottom: "1px dashed #eee" }}>
                <b>{b.binCode}</b> — {b.fillLevel}% • {b.status}
              </div>
            ))}
            {(route?.includedBins ?? []).length === 0 && <div style={{ opacity: 0.7 }}>No included bins.</div>}
          </div>

          <h3 style={{ marginTop: 12 }}>Excluded ({route?.excludedBins?.length ?? 0})</h3>
          <div style={{ maxHeight: 280, overflow: "auto" }}>
            {(route?.excludedBins ?? []).map((b) => (
              <div key={`excl-${b.binId}`} style={{ padding: "6px 0", borderBottom: "1px dashed #eee" }}>
                <b>{b.binCode}</b> — {b.fillLevel}% •{" "}
                <span style={{ opacity: 0.85 }}>{reasonLabel(b.reason)}</span>
              </div>
            ))}
            {(route?.excludedBins ?? []).length === 0 && <div style={{ opacity: 0.7 }}>No excluded bins.</div>}
          </div>

          <div style={{ marginTop: 12, fontSize: 13, opacity: 0.8 }}>
            <b>Legend</b>
            <div>Start: blue</div>
            <div>End: purple</div>
            <div>Included: colored</div>
            <div>Excluded: gray (reason shown)</div>
          </div>

          <div style={{ marginTop: 10, fontSize: 12, opacity: 0.75 }}>
            Tip: If OSRM is blocked/offline, we automatically fall back to straight lines.
          </div>
        </div>
      </div>
    </div>
  );
}
