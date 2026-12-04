import { Navigate, Outlet, useLocation } from "react-router-dom";
import { RowsSkeleton } from "../../components/dashboard/DashboardStates";
import { useAuth } from "./AuthContext";

export default function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <main className="workspace min-h-dvh">
        <div className="ws-page">
          <h1 className="ws-heading mb-3">Restoring your session</h1>
          <div className="ws-card px-4"><RowsSkeleton rows={2} label="Restoring your session" /></div>
        </div>
      </main>
    );
  }
  return isAuthenticated ? <Outlet /> : <Navigate to="/login" replace state={{ from: location }} />;
}
