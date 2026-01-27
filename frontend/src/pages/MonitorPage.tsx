import { useCallback, useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";
import type { LatLngExpression } from "leaflet";
import "leaflet/dist/leaflet.css";

import { listBins } from "../api/bins";
import type { Bin } from "../api/bins";

import { buildAlerts } from "../utils/alerts";
import { statusToColor } from "../utils/binColor";
import { formatTime } from "../utils/time";

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  return "Something went wrong";
}

export default function MonitorPage() {
  const [bins, setBins] = useState<Bin[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const alerts = useMemo(() => buildAlerts(bins), [bins]);

  // ✅ react-leaflet wants Leaflet's LatLngExpression type
  const mapCenter = useMemo<LatLngExpression>(() => {
    if (bins.length > 0) return [bins[0].latitude, bins[0].longitude];
    return [6.9271, 79.8612]; // Colombo fallback
  }, [bins]);

  const refresh = useCallback(async () => {
    setError("");
    try {
      const data = await listBins();
      setBins(data);
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [refresh]);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.6fr 1fr",
        gap: 14,
        padding: 14,
      }}
    >
      {/* LEFT: MAP */}
      <div style={{ border: "1px solid #ddd", borderRadius: 14, overflow: "hidden" }}>
        <div
          style={{
            padding: 12,
            borderBottom: "1px solid #eee",
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <div>
            <h2 style={{ margin: 0 }}>Monitoring Dashboard</h2>
            <p style={{ margin: 0, opacity: 0.75, fontSize: 13 }}>
              Map updates every 4 seconds
            </p>
          </div>
          <button onClick={refresh}>Refresh</button>
        </div>

        {error && (
          <div
            style={{
              padding: 12,
              background: "#ffe8e8",
              borderBottom: "1px solid #ffb3b3",
            }}
          >
            <b>Error:</b> {error}
          </div>
        )}

        <div style={{ height: "78vh" }}>
          <MapContainer center={mapCenter} zoom={14} style={{ height: "100%", width: "100%" }}>
            <TileLayer
              // ✅ in some setups, TS complains about attribution type.
              // This cast keeps it clean without changing behavior.
              attribution={"© OpenStreetMap contributors" as unknown as string}
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {bins.map((b) => {
              const color = statusToColor(b.status);
              const radius = b.status === "OVERFLOW" ? 14 : b.status === "FULL" ? 12 : 10;

              return (
                <CircleMarker
                  key={b.id}
                  center={[b.latitude, b.longitude] as LatLngExpression}
                  // ✅ Some TS setups complain about CircleMarker radius typing.
                  // This prop is valid; cast keeps the compiler happy.
                  radius={radius as unknown as number}
                  pathOptions={{
                    color,
                    fillColor: color,
                    fillOpacity: b.enabled ? 0.9 : 0.25,
                    weight: 2,
                  }}
                >
                  <Popup>
                    <div style={{ minWidth: 220 }}>
                      <h3 style={{ margin: "0 0 6px 0" }}>{b.code}</h3>
                      <div>
                        <b>Status:</b> {b.status}
                      </div>
                      <div>
                        <b>Fill:</b> {b.fillLevel}%
                      </div>
                      <div>
                        <b>Overflow:</b> {String(b.overflow)}
                      </div>
                      <div>
                        <b>Zone:</b> {b.zone}
                      </div>
                      <div>
                        <b>Type:</b> {b.type}
                      </div>
                      <div>
                        <b>Enabled:</b> {String(b.enabled)}
                      </div>

                      <hr />

                      <div style={{ fontSize: 12, opacity: 0.85 }}>
                        <div>
                          <b>Last Sensor:</b> {formatTime(b.lastSensorAt)}
                        </div>
                        <div>
                          <b>Last Overflow:</b> {formatTime(b.lastOverflowAt)}
                        </div>
                        <div>
                          <b>Last Collected:</b> {formatTime(b.lastCollectedAt)}
                        </div>
                      </div>

                      <p style={{ marginTop: 8, fontSize: 12, opacity: 0.7 }}>
                        Tip: Update fill in <b>/sim/sensor</b> and watch this map change.
                      </p>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}
          </MapContainer>
        </div>
      </div>

      {/* RIGHT: ALERTS */}
      <div style={{ border: "1px solid #ddd", borderRadius: 14, overflow: "hidden" }}>
        <div style={{ padding: 12, borderBottom: "1px solid #eee" }}>
          <h2 style={{ margin: 0 }}>Alerts</h2>
          <p style={{ margin: 0, opacity: 0.75, fontSize: 13 }}>
            Critical first, then warnings
          </p>
        </div>

        {loading ? (
          <div style={{ padding: 12 }}>Loading…</div>
        ) : alerts.length === 0 ? (
          <div style={{ padding: 12 }}>No alerts. City is clean ✅</div>
        ) : (
          <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
            {alerts.map((a) => (
              <div
                key={`${a.level}-${a.binId}-${a.message}`}
                style={{
                  border: "1px solid #eee",
                  borderRadius: 12,
                  padding: 12,
                  background: a.level === "CRITICAL" ? "#fff1f1" : "#fff9e6",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <b>{a.level}</b>
                  <span style={{ opacity: 0.75 }}>
                    {a.code} • {a.zone}
                  </span>
                </div>
                <div style={{ marginTop: 6 }}>{a.message}</div>
                <div style={{ marginTop: 6, fontSize: 12, opacity: 0.7 }}>Bin ID: {a.binId}</div>
              </div>
            ))}
          </div>
        )}

        <div style={{ padding: 12, borderTop: "1px solid #eee", fontSize: 13, opacity: 0.8 }}>
          <div>
            <b>Legend</b>
          </div>
          <div>Green: Normal</div>
          <div>Yellow: Near full</div>
          <div>Orange: Full</div>
          <div>Red: Overflow</div>
          <div>Gray: Stale</div>
        </div>
      </div>
    </div>
  );
}