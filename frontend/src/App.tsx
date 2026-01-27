import { useEffect, useState } from "react";

const API = import.meta.env.VITE_API_BASE_URL;

export default function App() {
  const [msg, setMsg] = useState("loading...");

  useEffect(() => {
    fetch(`${API}/api/health`)
      .then((r) => r.text())
      .then(setMsg)
      .catch(() => setMsg("failed"));
  }, []);

  return (
    <div style={{ padding: 20 }}>
      <h1>Smart Waste System</h1>
      <p>Backend health: {msg}</p>
    </div>
  );
}