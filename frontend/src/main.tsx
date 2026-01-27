import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import HomePage from "./pages/HomePage";
import BinsAdminPage from "./pages/BinsAdminPage";
import SensorSimulatorPage from "./pages/SensorSimulatorPage";
import MonitorPage from "./pages/MonitorPage";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/admin/bins" element={<BinsAdminPage />} />
        <Route path="/sim/sensor" element={<SensorSimulatorPage />} />
        <Route path="/monitor" element={<MonitorPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);