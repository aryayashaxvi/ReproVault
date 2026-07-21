import { Routes, Route } from "react-router-dom";
import { Toaster } from "react-hot-toast";

import AppLayout from "./components/layout/AppLayout";
import ProtectedRoute from "./routes/ProtectedRoute";

import LandingPage from "./pages/LandingPage";
import { AuthPage } from "./pages/AuthPages";
import DashboardPage from "./pages/DashboardPage";
import { CreateBug, BugDetails } from "./pages/BugPages";
import ReportPage from "./pages/ReportPage";

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage register />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/bugs/new" element={<CreateBug />} />
            <Route path="/bugs/:id" element={<BugDetails />} />
            <Route path="/reports/:id" element={<ReportPage />} />
          </Route>
        </Route>

        <Route path="*" element={<LandingPage />} />
      </Routes>

      <Toaster position="top-right" />
    </>
  );
}