import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import HomePage from "./pages/HomePage";
import BinsAdminPage from "./pages/BinsAdminPage";
import SensorSimulatorPage from "./pages/SensorSimulatorPage";
import MonitorPage from "./pages/MonitorPage";
import RoutesAdminPage from "./pages/RoutesAdminPage";
import "./index.css";
import RouteMapPage from "./pages/RouteMapPage";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/admin/bins" element={<BinsAdminPage />} />
        <Route path="/admin/routes" element={<RoutesAdminPage />} />
        <Route path="/sim/sensor" element={<SensorSimulatorPage />} />
        <Route path="/monitor" element={<MonitorPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
        <Route path="/admin/routes/:id/map" element={<RouteMapPage />} />

      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
