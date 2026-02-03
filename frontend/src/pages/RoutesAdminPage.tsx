import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

type RouteStatus = "PLANNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
type StatusFilter = RouteStatus | "ALL";

type RouteSummary = {
  id: number;
  routeDate: string; // YYYY-MM-DD
  status: RouteStatus;

  threshold: number;
  cooldownHours: number;

  startLat: number;
  startLng: number;

  totalStops: number;
  estimatedDistanceKm: number | null;
  estimatedTimeMin: number | null;

  createdAt: string | null;
};

// ✅ Only for generate response (multi-route returns RouteDetailResponse[])
type RouteStop = {
  sequence: number;
  binId: number;
  binCode: string;
  zone: string;
  lat: number;
  lng: number;
  fillLevel: number;
  overflow: boolean;
  status: "NORMAL" | "NEAR_FULL" | "FULL" | "OVERFLOW" | "STALE";
  distanceFromPrevKm: number;
};

type RouteDetail = {
  id: number;
  routeDate: string;
  status: RouteStatus;
  threshold: number;
  cooldownHours: number;
  startLat: number;
  startLng: number;
  totalStops: number;
  estimatedDistanceKm: number | null;
  estimatedTimeMin: number | null;
  createdAt: string | null;
  stops: RouteStop[];
  includedBins?: unknown[];
  excludedBins?: unknown[];

  assignedDriverId?: number | null;
  truckCapacityLiters?: number | null;
};

type RouteGenerateRequest = {
  date: string; // YYYY-MM-DD
  threshold: number;

  includeOverflow: boolean;
  excludeDisabled: boolean;

  cooldownHours: number;
  excludeStale: boolean;

  startLat: number;
  startLng: number;

  maxStops: number; // max stops per route (split size)

  // ✅ D2: optional liters per route; 0/undefined means "no capacity limit"
  truckCapacityLiters?: number;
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

  const text = await res.text();
  return (text ? (JSON.parse(text) as T) : (undefined as unknown as T));
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  return "Something went wrong";
}

function todayISO(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function statusLabel(s: RouteStatus): string {
  if (s === "COMPLETED") return "DONE";
  return s;
}

function statusBadge(status: RouteStatus) {
  const bg =
    status === "PLANNED"
      ? "#546e7a"
      : status === "IN_PROGRESS"
      ? "#1565c0"
      : status === "COMPLETED"
      ? "#2e7d32"
      : "#424242";

  return (
    <span
      style={{
        display: "inline-block",
        padding: "4px 10px",
        borderRadius: 999,
        background: bg,
        color: "white",
        fontWeight: 700,
        fontSize: 12,
      }}
    >
      {statusLabel(status)}
    </span>
  );
}

function isStatusFilter(v: string): v is StatusFilter {
  return v === "ALL" || v === "PLANNED" || v === "IN_PROGRESS" || v === "COMPLETED" || v === "CANCELLED";
}

export default function RoutesAdminPage() {
  const [routes, setRoutes] = useState<RouteSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [info, setInfo] = useState("");

  // Generate form
  const [date, setDate] = useState<string>(todayISO());
  const [threshold, setThreshold] = useState<number>(70);
  const [includeOverflow, setIncludeOverflow] = useState<boolean>(true);
  const [excludeDisabled, setExcludeDisabled] = useState<boolean>(true);
  const [cooldownHours, setCooldownHours] = useState<number>(6);
  const [excludeStale, setExcludeStale] = useState<boolean>(true);
  const [startLat, setStartLat] = useState<number>(6.9271);
  const [startLng, setStartLng] = useState<number>(79.8612);
  const [maxStops, setMaxStops] = useState<number>(50);

  // ✅ D2: truck capacity
  const [truckCapacityLiters, setTruckCapacityLiters] = useState<number>(0); // 0 = disabled

  // Filter
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  // ✅ E: driver filter
  const [driverFilter, setDriverFilter] = useState<string>(""); // blank = no filter

  // ✅ E: assign driver input per route row
  const [assignDriverInput, setAssignDriverInput] = useState<Record<number, string>>({});

  const canGenerate = useMemo(() => {
    return (
      date.trim().length > 0 &&
      threshold >= 0 &&
      threshold <= 100 &&
      cooldownHours >= 0 &&
      cooldownHours <= 168 &&
      maxStops >= 1 &&
      maxStops <= 500 &&
      Number.isFinite(startLat) &&
      Number.isFinite(startLng) &&
      (truckCapacityLiters >= 0 && truckCapacityLiters <= 200000)
    );
  }, [date, threshold, cooldownHours, maxStops, startLat, startLng, truckCapacityLiters]);

  const loadRoutes = useCallback(async () => {
    setError("");
    setInfo("");
    setLoading(true);

    try {
      const qs = new URLSearchParams();
      qs.set("date", date);
      if (statusFilter !== "ALL") qs.set("status", statusFilter);

      const driverId = Number(driverFilter);
      if (driverFilter.trim().length > 0 && Number.isFinite(driverId)) {
        qs.set("driverId", String(driverId));
      }

      const data = await http<RouteSummary[]>(`${API}/api/routes?${qs.toString()}`);
      setRoutes(data);
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [date, statusFilter, driverFilter]);

  useEffect(() => {
    loadRoutes();
  }, [loadRoutes]);

  async function generateRoute() {
    if (!canGenerate) return;

    setError("");
    setInfo("");

    try {
      const payload: RouteGenerateRequest = {
        date,
        threshold,
        includeOverflow,
        excludeDisabled,
        cooldownHours,
        excludeStale,
        startLat,
        startLng,
        maxStops,
      };

      if (truckCapacityLiters > 0) payload.truckCapacityLiters = truckCapacityLiters;

      const created = await http<RouteDetail[]>(`${API}/api/routes/generate`, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const count = Array.isArray(created) ? created.length : 0;
      const totalStops = Array.isArray(created) ? created.reduce((sum, r) => sum + (r.totalStops ?? 0), 0) : 0;

      setInfo(
        count > 0
          ? `Generated ${count} route(s) (${totalStops} total stop(s)) with maxStops=${maxStops} per route${
              truckCapacityLiters > 0 ? ` and truckCapacityLiters=${truckCapacityLiters}.` : "."
            }`
          : "Generated 0 routes (no bins matched selection rules)."
      );

      await loadRoutes();
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  }

  async function setRouteStatus(id: number, next: RouteStatus) {
    setError("");
    setInfo("");
    try {
      await http(`${API}/api/routes/${id}/status?value=${encodeURIComponent(next)}`, { method: "PATCH" });
      await loadRoutes();
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  }

  // ✅ E: assign driver
  async function assignDriver(routeId: number) {
    setError("");
    setInfo("");

    const raw = (assignDriverInput[routeId] ?? "").trim();
    const driverId = Number(raw);

    if (!raw || !Number.isFinite(driverId) || driverId <= 0) {
      setError("Please enter a valid numeric Driver ID (e.g., 6).");
      return;
    }

    try {
      await http(`${API}/api/routes/${routeId}/assign?driverId=${encodeURIComponent(String(driverId))}`, {
        method: "PATCH",
      });
      setInfo(`Assigned Driver ID ${driverId} to Route #${routeId}.`);
      await loadRoutes();
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  }

  function renderActions(r: RouteSummary) {
    const btn: React.CSSProperties = {
      padding: "8px 14px",
      borderRadius: 10,
      border: "1px solid #555",
      background: "#1b1b1b",
      color: "white",
      cursor: "pointer",
      fontWeight: 700,
      minWidth: 100,
    };

    const danger: React.CSSProperties = {
      ...btn,
      border: "1px solid #ffb3b3",
      background: "#3a1b1b",
    };

    if (r.status === "PLANNED") {
      return (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button style={btn} onClick={() => setRouteStatus(r.id, "IN_PROGRESS")}>
            Start
          </button>
          <button style={danger} onClick={() => setRouteStatus(r.id, "CANCELLED")}>
            Cancel
          </button>
        </div>
      );
    }

    if (r.status === "IN_PROGRESS") {
      return (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button style={btn} onClick={() => setRouteStatus(r.id, "COMPLETED")}>
            Complete
          </button>
          <button style={danger} onClick={() => setRouteStatus(r.id, "CANCELLED")}>
            Cancel
          </button>
        </div>
      );
    }

    return <span style={{ opacity: 0.6 }}>—</span>;
  }

  function handleStatusFilterChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const v = e.target.value;
    if (isStatusFilter(v)) setStatusFilter(v);
  }

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: 20 }}>
      <h1 style={{ marginTop: 0 }}>Pillar 2 — Route Optimization (Admin)</h1>
      <p style={{ marginTop: 0, opacity: 0.8 }}>
        Generate smart routes + manage status transitions (PLANNED → IN_PROGRESS → DONE). Filter by driver too.
      </p>

      {error && (
        <div
          style={{
            background: "#ffe8e8",
            border: "1px solid #ffb3b3",
            padding: 12,
            borderRadius: 10,
            marginBottom: 12,
          }}
        >
          <b>Error:</b> {error}
        </div>
      )}

      {info && (
        <div
          style={{
            background: "#e8f5e9",
            border: "1px solid #b7dfbd",
            padding: 12,
            borderRadius: 10,
            marginBottom: 12,
            color: "#0b3d17",
          }}
        >
          <b>OK:</b> {info}
        </div>
      )}

      <div style={{ border: "1px solid #ddd", borderRadius: 14, padding: 16, marginBottom: 16 }}>
        <h2 style={{ marginTop: 0 }}>Generate Route</h2>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <label style={{ display: "grid", gap: 6 }}>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            Threshold (%)
            <input type="number" value={threshold} min={0} max={100} onChange={(e) => setThreshold(Number(e.target.value))} />
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            Cooldown (hours)
            <input type="number" value={cooldownHours} min={0} max={168} onChange={(e) => setCooldownHours(Number(e.target.value))} />
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            Start Lat
            <input type="number" value={startLat} onChange={(e) => setStartLat(Number(e.target.value))} />
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            Start Lng
            <input type="number" value={startLng} onChange={(e) => setStartLng(Number(e.target.value))} />
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            Max stops (per route)
            <input type="number" value={maxStops} min={1} max={500} onChange={(e) => setMaxStops(Number(e.target.value))} />
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            Truck capacity (liters) — optional
            <input
              type="number"
              value={truckCapacityLiters}
              min={0}
              max={200000}
              onChange={(e) => setTruckCapacityLiters(Number(e.target.value))}
            />
            <span style={{ fontSize: 12, opacity: 0.7 }}>
              Set 0 to disable. Uses bin.capacityLiters (default 120L).
            </span>
          </label>
        </div>

        <div style={{ display: "flex", gap: 18, marginTop: 12, alignItems: "center", flexWrap: "wrap" }}>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" checked={includeOverflow} onChange={(e) => setIncludeOverflow(e.target.checked)} />
            Always include overflow bins
          </label>

          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" checked={excludeDisabled} onChange={(e) => setExcludeDisabled(e.target.checked)} />
            Exclude disabled bins
          </label>

          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" checked={excludeStale} onChange={(e) => setExcludeStale(e.target.checked)} />
            Exclude stale bins
          </label>

          <button onClick={generateRoute} disabled={!canGenerate}>
            Generate
          </button>

          <button onClick={loadRoutes}>Refresh</button>
        </div>
      </div>

      <div style={{ border: "1px solid #ddd", borderRadius: 14, padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <h2 style={{ marginTop: 0, marginBottom: 10 }}>Routes for {date}</h2>

          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              Status:
              <select value={statusFilter} onChange={handleStatusFilterChange}>
                <option value="ALL">ALL</option>
                <option value="PLANNED">PLANNED</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="COMPLETED">DONE</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </label>

            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              Driver ID:
              <input
                type="number"
                value={driverFilter}
                placeholder="(optional)"
                onChange={(e) => setDriverFilter(e.target.value)}
                style={{ width: 120 }}
              />
            </label>

            <button onClick={loadRoutes}>Apply</button>
          </div>
        </div>

        {loading ? (
          <div>Loading…</div>
        ) : routes.length === 0 ? (
          <div style={{ opacity: 0.8 }}>No routes yet for this date/filter.</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid #eee" }}>
                  <th style={{ padding: "10px 8px" }}>ID</th>
                  <th style={{ padding: "10px 8px" }}>Status</th>
                  <th style={{ padding: "10px 8px" }}>Threshold</th>
                  <th style={{ padding: "10px 8px" }}>Stops</th>
                  <th style={{ padding: "10px 8px" }}>Est. km</th>
                  <th style={{ padding: "10px 8px" }}>Est. min</th>
                  <th style={{ padding: "10px 8px" }}>Created</th>
                  <th style={{ padding: "10px 8px" }}>Map</th>
                  <th style={{ padding: "10px 8px" }}>Assign Driver</th>
                  <th style={{ padding: "10px 8px" }}>Actions</th>
                </tr>
              </thead>

              <tbody>
                {routes.map((r) => (
                  <tr key={r.id} style={{ borderBottom: "1px solid #f2f2f2" }}>
                    <td style={{ padding: "10px 8px" }}>#{r.id}</td>
                    <td style={{ padding: "10px 8px" }}>{statusBadge(r.status)}</td>
                    <td style={{ padding: "10px 8px" }}>{r.threshold}%</td>
                    <td style={{ padding: "10px 8px" }}>{r.totalStops}</td>
                    <td style={{ padding: "10px 8px" }}>{r.estimatedDistanceKm ?? "-"}</td>
                    <td style={{ padding: "10px 8px" }}>{r.estimatedTimeMin ?? "-"}</td>
                    <td style={{ padding: "10px 8px" }}>{r.createdAt ?? "-"}</td>
                    <td style={{ padding: "10px 8px" }}>
                      <Link to={`/admin/routes/${r.id}/map`}>View Map</Link>
                    </td>

                    <td style={{ padding: "10px 8px" }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <input
                          type="number"
                          placeholder="Driver ID"
                          value={assignDriverInput[r.id] ?? ""}
                          onChange={(e) =>
                            setAssignDriverInput((prev) => ({
                              ...prev,
                              [r.id]: e.target.value,
                            }))
                          }
                          style={{ width: 110 }}
                        />
                        <button onClick={() => assignDriver(r.id)}>Assign</button>
                      </div>
                    </td>

                    <td style={{ padding: "10px 8px" }}>{renderActions(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ marginTop: 10, fontSize: 13, opacity: 0.7 }}>
          Tip: Assign a driver to routes and then filter by Driver ID.
        </div>
      </div>
    </div>
  );
}
