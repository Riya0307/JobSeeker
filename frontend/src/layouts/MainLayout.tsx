import { Link, Outlet } from "react-router-dom";
import WorkspaceIcon from "../components/WorkspaceIcon";
import { useAuth } from "../features/auth/AuthContext";

function MainLayout() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="workspace min-h-dvh">
      <header className="ws-divider border-b bg-white">
        <nav aria-label="Public navigation" className="mx-auto flex max-w-[var(--ws-width)] flex-wrap items-center justify-between gap-3 px-[var(--ws-inset)] py-3 sm:py-4">
          <Link to="/" className="inline-flex items-center gap-2 font-bold tracking-tight">
            <span className="ws-brand-mark grid size-8 place-items-center rounded-lg"><WorkspaceIcon name="brand" size={18} /></span>
            JobSeeker
          </Link>
          {isAuthenticated ? (
            <Link to="/dashboard" className="ws-button ws-button-primary">Dashboard</Link>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/login" className="ws-button">Sign in</Link>
              <Link to="/register" className="ws-button ws-button-primary">Register</Link>
            </div>
          )}
        </nav>
      </header>
      <main className="ws-page">
        <Outlet />
      </main>
    </div>
  );
}

export default MainLayout;
