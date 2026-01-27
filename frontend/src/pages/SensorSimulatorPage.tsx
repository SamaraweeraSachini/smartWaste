import { useCallback, useEffect, useMemo, useState } from "react";
import { listBins, setBinOverflow, setBinSimPaused, updateBinSensor } from "../api/bins";
import type { Bin } from "../api/bins";

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  return "Something went wrong";
}

function statusColor(status: Bin["status"]) {
  switch (status) {
    case "NORMAL":
      return "#2e7d32";
    case "NEAR_FULL":
      return "#f9a825";
    case "FULL":
      return "#ef6c00";
    case "OVERFLOW":
      return "#c62828";
    case "STALE":
      return "#546e7a";
  }
}

export default function SensorSimulatorPage() {
  const [bins, setBins] = useState<Bin[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [fill, setFill] = useState<number>(50);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const selected = useMemo(
    () => bins.find((b) => b.id === selectedId) || null,
    [bins, selectedId]
  );

  const refresh = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const data = await listBins();
      setBins(data);
      setSelectedId((prev) => (prev === null && data.length > 0 ? data[0].id : prev));
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function sendSensor() {
    if (!selectedId) return;
    setError("");
    try {
      await updateBinSensor(selectedId, fill);
      await refresh();
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  }

  async function toggleOverflow() {
    if (!selected) return;
    setError("");
    try {
      await setBinOverflow(selected.id, !selected.overflow);
      await refresh();
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  }

  async function togglePaused() {
    if (!selected) return;
    setError("");
    try {
      await setBinSimPaused(selected.id, !selected.simPaused);
      await refresh();
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  }

  return (
    <div style={{ maxWidth: 900, margin: "0 auto", padding: 20 }}>
      <h1>Pillar 1 — Step 4: Simulator Control (Pause per bin)</h1>
      <p style={{ opacity: 0.8, marginTop: 0 }}>
        Pause a bin to freeze its sensor updates (backend ignores updates).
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

      <div
        style={{
          border: "1px solid #ddd",
          padding: 16,
          borderRadius: 14,
          marginBottom: 16,
        }}
      >
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <label>
            Select Bin:&nbsp;
            <select
              value={selectedId ?? ""}
              onChange={(e) => setSelectedId(Number(e.target.value))}
            >
              {bins.map((b) => (
                <option key={b.id} value={b.id}>
                  #{b.id} - {b.code} ({b.zone})
                </option>
              ))}
            </select>
          </label>

          <label>
            Fill Level:&nbsp;
            <input
              type="number"
              value={fill}
              onChange={(e) => setFill(Number(e.target.value))}
              style={{ width: 90 }}
            />
          </label>

          <button onClick={sendSensor} disabled={!selectedId || selected?.simPaused}>
            Send Sensor Update
          </button>

          <button onClick={toggleOverflow} disabled={!selected}>
            Toggle Overflow
          </button>

          <button onClick={togglePaused} disabled={!selected}>
            {selected?.simPaused ? "Resume Bin" : "Pause Bin"}
          </button>

          <button onClick={refresh}>Refresh</button>
        </div>

        {loading ? (
          <p style={{ marginTop: 12 }}>Loading...</p>
        ) : !selected ? (
          <p style={{ marginTop: 12 }}>No bin selected.</p>
        ) : (
          <div style={{ marginTop: 14 }}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span
                style={{
                  padding: "4px 10px",
                  borderRadius: 999,
                  background: statusColor(selected.status),
                  color: "white",
                  fontWeight: 700,
                }}
              >
                {selected.status}
              </span>

              <span>Fill: {selected.fillLevel}%</span>
              <span>Overflow: {String(selected.overflow)}</span>

              <span
                style={{
                  padding: "4px 10px",
                  borderRadius: 999,
                  background: selected.simPaused ? "#111" : "#eee",
                  color: selected.simPaused ? "white" : "black",
                  fontWeight: 700,
                }}
              >
                {selected.simPaused ? "PAUSED" : "LIVE"}
              </span>
            </div>

            <div style={{ marginTop: 10, fontSize: 14, opacity: 0.85 }}>
              <div>lastSensorAt: {selected.lastSensorAt ?? "null"}</div>
              <div>lastOverflowAt: {selected.lastOverflowAt ?? "null"}</div>
              <div>lastCollectedAt: {selected.lastCollectedAt ?? "null"}</div>
            </div>
          </div>
        )}
      </div>

      <div style={{ opacity: 0.8 }}>
        <p style={{ marginBottom: 6 }}>✅ Step 4 is DONE if:</p>
        <ul style={{ marginTop: 0 }}>
          <li>You can pause a bin (shows PAUSED)</li>
          <li>While paused, sensor updates don’t change fillLevel</li>
          <li>Resume makes sensor updates work again</li>
        </ul>
      </div>
    </div>
  );
}