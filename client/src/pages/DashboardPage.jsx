import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios";

export default function DashboardPage() {
  const [data, setData] = useState({
    items: [],
    total: 0,
  });

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadBugs = useCallback(async (searchTerm = "") => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/bugs", {
        params: {
          search: searchTerm,
        },
      });

      setData(response.data.data);
    } catch (requestError) {
      console.error("Unable to load investigations:", requestError);
      setError(
        requestError.response?.data?.message ||
          "Unable to load investigations."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBugs();
  }, [loadBugs]);

  function handleSearch(event) {
    const value = event.target.value;

    setSearch(value);
    loadBugs(value);
  }

  const investigations = data.items || [];

  const totals = {
    total: data.total || 0,
    open: investigations.filter((bug) => bug.status !== "completed").length,
    critical: investigations.filter(
      (bug) => bug.latestSeverity === "critical"
    ).length,
    completed: investigations.filter(
      (bug) => bug.status === "completed"
    ).length,
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Investigations</h1>
          <p className="mt-1 text-slate-500">
            Track evidence and AI bug analysis.
          </p>
        </div>

        <Link className="btn btn-primary" to="/bugs/new">
          + New investigation
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card p-4">
          <p className="text-sm text-slate-500">Total investigations</p>
          <strong className="text-2xl">{totals.total}</strong>
        </div>

        <div className="card p-4">
          <p className="text-sm text-slate-500">Open bugs</p>
          <strong className="text-2xl">{totals.open}</strong>
        </div>

        <div className="card p-4">
          <p className="text-sm text-slate-500">Critical bugs</p>
          <strong className="text-2xl">{totals.critical}</strong>
        </div>

        <div className="card p-4">
          <p className="text-sm text-slate-500">Completed reports</p>
          <strong className="text-2xl">{totals.completed}</strong>
        </div>
      </div>

      <input
        className="input mt-7 max-w-md"
        placeholder="Search by title"
        value={search}
        onChange={handleSearch}
      />

      {loading && (
        <div className="card mt-4 p-8 text-center text-slate-500">
          Loading investigations...
        </div>
      )}

      {!loading && error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="mt-4 space-y-3">
          {investigations.map((bug) => (
            <Link
              key={bug._id}
              to={`/bugs/${bug._id}`}
              className="card block p-4 hover:border-primary"
            >
              <div className="flex items-center justify-between gap-3">
                <b>{bug.title}</b>

                <span className="badge bg-indigo-50 text-indigo-700">
                  {bug.status}
                </span>
              </div>

              <p className="mt-1 truncate text-sm text-slate-500">
                {bug.description || "No description yet"}
              </p>
            </Link>
          ))}

          {investigations.length === 0 && (
            <div className="card p-8 text-center text-slate-500">
              No investigations yet. Start with the bug you are trying to
              reproduce.
            </div>
          )}
        </div>
      )}
    </>
  );
}