import { useEffect, useState } from "react";
import {
  Link,
  Outlet,
  useNavigate,
} from "react-router-dom";
import {
  Bug,
  ChevronDown,
  ChevronUp,
  FileSearch,
  LogOut,
  Plus,
} from "lucide-react";

import api from "../../api/axios";
import useAuth from "../../hooks/useAuth";

export default function AppLayout() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();

  const [investigations, setInvestigations] = useState([]);
  const [investigationCount, setInvestigationCount] = useState(0);
  const [showInvestigations, setShowInvestigations] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadInvestigations() {
      try {
        const response = await api.get("/bugs", {
          params: {
            page: 1,
            limit: 10,
          },
        });

        if (!cancelled) {
          setInvestigations(response.data.data.items || []);
          setInvestigationCount(response.data.data.total || 0);
        }
      } catch (error) {
        console.error("Unable to load sidebar investigations:", error);
      }
    }

    loadInvestigations();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    try {
      await api.post("/auth/logout");
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      setUser(null);
      navigate("/");
    }
  }

  return (
    <div className="min-h-screen md:flex">
      <aside className="bg-ink min-h-screen p-5 text-white md:w-64">
        <Link
          to="/dashboard"
          className="flex items-center gap-2 text-xl font-bold"
        >
          <Bug />
          ReproVault
        </Link>

        <p className="mt-1 text-sm text-slate-400">
          Evidence-led investigations
        </p>

        <nav className="mt-10 space-y-2">
          <button
            className="flex w-full items-center justify-between rounded-lg bg-white/10 px-3 py-3 text-left hover:bg-white/15"
            onClick={() =>
              setShowInvestigations((isVisible) => !isVisible)
            }
          >
            <span className="flex items-center gap-2">
              <FileSearch className="h-4 w-4" />
              Investigations
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs">
                {investigationCount}
              </span>
            </span>

            {showInvestigations ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {showInvestigations && (
            <div className="space-y-1 rounded-lg bg-black/15 p-2">
              <Link
                className="block rounded px-2 py-2 text-sm text-slate-200 hover:bg-white/10"
                to="/dashboard"
              >
                View all investigations
              </Link>

              {investigations.length === 0 && (
                <p className="px-2 py-2 text-xs text-slate-400">
                  No investigations yet.
                </p>
              )}

              {investigations.map((investigation) => (
                <Link
                  key={investigation._id}
                  to={`/bugs/${investigation._id}`}
                  className="block truncate rounded px-2 py-2 text-sm text-slate-300 hover:bg-white/10"
                  title={investigation.title}
                >
                  {investigation.title}
                </Link>
              ))}
            </div>
          )}

          <Link
            className="block rounded-lg px-3 py-2 hover:bg-white/10"
            to="/bugs/new"
          >
            <Plus className="mr-2 inline h-4 w-4" />
            New investigation
          </Link>
        </nav>

        <div className="mt-12 text-sm text-slate-300">
          {user?.name}
        </div>

        <button
          onClick={handleLogout}
          className="mt-3 flex items-center gap-2 text-sm text-slate-300"
        >
          <LogOut className="h-4 w-4" />
          Log out
        </button>
      </aside>

      <main className="flex-1 p-5 md:p-9">
        <Outlet />
      </main>
    </div>
  );
}