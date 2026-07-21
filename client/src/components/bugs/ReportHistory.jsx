import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";

import api from "../../api/axios";

export default function ReportHistory({ bugId, refreshKey }) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);

  const loadReports = useCallback(async () => {
    try {
      setLoading(true);

      const response = await api.get(
        `/bugs/${bugId}/reports`
      );

      setReports(response.data.data.reports || []);
    } catch (error) {
      console.error("Unable to load report history:", error);
      setReports([]);
    } finally {
      setLoading(false);
    }
  }, [bugId]);

  useEffect(() => {
    loadReports();
  }, [loadReports, refreshKey]);

  async function handleDelete(report) {
    const shouldDelete = window.confirm(
      `Delete report version ${report.version}?\n\nThis removes the report from MongoDB and its stored JSON file from ImageKit.`
    );

    if (!shouldDelete) {
      return;
    }

    try {
      setDeletingId(report._id);

      const response = await api.delete(
        `/reports/${report._id}`
      );

      const warning = response.data.data?.warning;

      if (warning) {
        toast.error(warning);
      } else {
        toast.success(`Report version ${report.version} deleted.`);
      }

      await loadReports();
    } catch (error) {
      console.error("Unable to delete report:", error);

      toast.error(
        error.response?.data?.message ||
          "Unable to delete this report."
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="card mt-6 p-5">
      <h2 className="font-bold">Report history</h2>

      <p className="mt-1 text-sm text-slate-500">
        Every completed analysis creates a new report version.
      </p>

      {loading && (
        <p className="mt-4 text-sm text-slate-500">
          Loading report history...
        </p>
      )}

      {!loading && reports.length === 0 && (
        <p className="mt-4 text-sm text-slate-500">
          No completed reports yet.
        </p>
      )}

      <div className="mt-4 space-y-3">
        {reports.map((report) => (
          <div
            key={report._id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-slate-50 p-4"
          >
            <div>
              <p className="font-semibold">
                Report version {report.version}
              </p>

              <p className="mt-1 text-sm text-slate-500">
                Severity:{" "}
                {report.reportData?.classification?.severity || "unknown"}
                {" · "}
                Confidence:{" "}
                {report.reportData?.classification?.confidence || 0}%
              </p>

              <p className="mt-1 text-xs text-slate-400">
                Created: {new Date(report.createdAt).toLocaleString()}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                className="btn btn-secondary"
                to={`/reports/${report._id}`}
              >
                View report
              </Link>

              <button
                className="btn bg-red-600 text-white"
                disabled={deletingId === report._id}
                onClick={() => handleDelete(report)}
              >
                {deletingId === report._id
                  ? "Deleting..."
                  : "Delete report"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}