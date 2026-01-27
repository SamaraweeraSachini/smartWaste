import { useEffect, useMemo, useState } from "react";
import {
  createBin,
  listBins,
  setBinEnabled,
  updateBin,
} from "../api/bins";
import type { Bin, BinType } from "../api/bins";

const BIN_TYPES: BinType[] = [
  "GENERAL",
  "RECYCLING",
  "ORGANIC",
  "GLASS",
  "PAPER",
  "PLASTIC",
  "OTHER",
];

type FormState = {
  code: string;
  latitude: string;
  longitude: string;
  zone: string;
  capacityLiters: string;
  type: BinType;
  enabled: boolean;
};

function emptyForm(): FormState {
  return {
    code: "",
    latitude: "",
    longitude: "",
    zone: "",
    capacityLiters: "120",
    type: "GENERAL",
    enabled: true,
  };
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  return "Something went wrong";
}

export default function BinsAdminPage() {
  const [bins, setBins] = useState<Bin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");

  const [form, setForm] = useState<FormState>(emptyForm());
  const [editingId, setEditingId] = useState<number | null>(null);
  const isEditing = editingId !== null;

  const canSubmit = useMemo(() => {
    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    const cap = Number(form.capacityLiters);
    return (
      form.code.trim().length > 0 &&
      form.zone.trim().length > 0 &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Number.isFinite(cap) &&
      cap >= 10
    );
  }, [form]);

  async function refresh() {
    setError("");
    setLoading(true);
    try {
      const data = await listBins();
      setBins(data);
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  function startEdit(b: Bin) {
    setEditingId(b.id);
    setForm({
      code: b.code,
      latitude: String(b.latitude),
      longitude: String(b.longitude),
      zone: b.zone,
      capacityLiters: String(b.capacityLiters),
      type: b.type,
      enabled: b.enabled,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function reset() {
    setEditingId(null);
    setForm(emptyForm());
  }

  async function submit() {
    if (!canSubmit) return;
    setError("");

    const payload = {
      code: form.code.trim(),
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
      zone: form.zone.trim(),
      capacityLiters: Number(form.capacityLiters),
      type: form.type,
      enabled: form.enabled,
    };

    try {
      if (isEditing && editingId !== null) {
        await updateBin(editingId, payload);
      } else {
        await createBin(payload);
      }
      await refresh();
      reset();
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  }

  async function toggleEnabled(b: Bin) {
    setError("");
    try {
      await setBinEnabled(b.id, !b.enabled);
      await refresh();
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  }

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: 20 }}>
      <h1 style={{ marginBottom: 6 }}>Pillar 1 — Step 1: Bin Master Data</h1>
      <p style={{ marginTop: 0, opacity: 0.8 }}>
        Use this page to verify: list, add, edit, enable/disable, zone updates.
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

      {/* Form */}
      <div
        style={{
          border: "1px solid #ddd",
          padding: 16,
          borderRadius: 14,
          marginBottom: 16,
        }}
      >
        <h2 style={{ marginTop: 0 }}>
          {isEditing ? `Edit Bin #${editingId}` : "Add New Bin"}
        </h2>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 12,
          }}
        >
          <label>
            Code
            <input
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              style={{ width: "100%" }}
              placeholder="BIN-010"
            />
          </label>

          <label>
            Zone / Ward
            <input
              value={form.zone}
              onChange={(e) => setForm({ ...form, zone: e.target.value })}
              style={{ width: "100%" }}
              placeholder="Ward A"
            />
          </label>

          <label>
            Type
            <select
              value={form.type}
              onChange={(e) =>
                setForm({ ...form, type: e.target.value as BinType })
              }
              style={{ width: "100%" }}
            >
              {BIN_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          <label>
            Latitude
            <input
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
              style={{ width: "100%" }}
              placeholder="6.9271"
            />
          </label>

          <label>
            Longitude
            <input
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
              style={{ width: "100%" }}
              placeholder="79.8612"
            />
          </label>

          <label>
            Capacity (Liters)
            <input
              value={form.capacityLiters}
              onChange={(e) =>
                setForm({ ...form, capacityLiters: e.target.value })
              }
              style={{ width: "100%" }}
              placeholder="120"
            />
          </label>

          <label
            style={{
              display: "flex",
              gap: 10,
              alignItems: "center",
              marginTop: 22,
            }}
          >
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
            />
            Enabled
          </label>
        </div>

        <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
          <button onClick={submit} disabled={!canSubmit}>
            {isEditing ? "Save Changes" : "Create Bin"}
          </button>
          {isEditing && <button onClick={reset}>Cancel Edit</button>}
          <button onClick={refresh}>Refresh</button>
        </div>
      </div>

      {/* List */}
      <div
        style={{
          border: "1px solid #ddd",
          padding: 16,
          borderRadius: 14,
        }}
      >
        <h2 style={{ marginTop: 0 }}>Bins</h2>

        {loading ? (
          <p>Loading...</p>
        ) : bins.length === 0 ? (
          <p>No bins found.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left" }}>
                <th style={{ borderBottom: "1px solid #eee", paddingBottom: 8 }}>
                  ID
                </th>
                <th style={{ borderBottom: "1px solid #eee", paddingBottom: 8 }}>
                  Code
                </th>
                <th style={{ borderBottom: "1px solid #eee", paddingBottom: 8 }}>
                  Zone
                </th>
                <th style={{ borderBottom: "1px solid #eee", paddingBottom: 8 }}>
                  Type
                </th>
                <th style={{ borderBottom: "1px solid #eee", paddingBottom: 8 }}>
                  Lat/Lng
                </th>
                <th style={{ borderBottom: "1px solid #eee", paddingBottom: 8 }}>
                  Capacity
                </th>
                <th style={{ borderBottom: "1px solid #eee", paddingBottom: 8 }}>
                  Enabled
                </th>
                <th style={{ borderBottom: "1px solid #eee", paddingBottom: 8 }}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {bins.map((b) => (
                <tr key={b.id}>
                  <td style={{ padding: "10px 0" }}>{b.id}</td>
                  <td>{b.code}</td>
                  <td>{b.zone}</td>
                  <td>{b.type}</td>
                  <td>
                    {b.latitude.toFixed(4)}, {b.longitude.toFixed(4)}
                  </td>
                  <td>{b.capacityLiters}L</td>
                  <td>{b.enabled ? "YES" : "NO"}</td>
                  <td style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => startEdit(b)}>Edit</button>
                    <button onClick={() => toggleEnabled(b)}>
                      {b.enabled ? "Disable" : "Enable"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div style={{ marginTop: 16, opacity: 0.75 }}>
        <p style={{ marginBottom: 6 }}>✅ Step 1 is “DONE” only if:</p>
        <ul style={{ marginTop: 0 }}>
          <li>Bins list loads</li>
          <li>You can create a new bin and it stays after refresh</li>
          <li>You can edit zone/type/location and it stays after refresh</li>
          <li>Enable/Disable works and stays after refresh</li>
        </ul>
      </div>
    </div>
  );
}