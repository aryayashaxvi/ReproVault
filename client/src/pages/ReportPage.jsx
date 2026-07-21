import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "../api/axios";

export default function ReportPage() {
  const { id } = useParams();

  const [report, setReport] = useState(null);
  const [tab, setTab] = useState("Overview");

  useEffect(() => {
    api
      .get(`/reports/${id}`)
      .then((response) => {
        setReport(response.data.data.report);
      })
      .catch((error) => {
        console.error("Unable to load report:", error);
      });
  }, [id]);

  if (!report) {
    return <p>Loading report...</p>;
  }

  const data = report.reportData;

  const content = {
    Overview: (
      <>
        <h2 className="text-xl font-bold">{data.summary}</h2>

        <p className="mt-3">
          Affected component:{" "}
          <b>{data.classification.affectedComponent}</b>
        </p>

        <h3 className="mt-6 font-bold">Root-cause hypotheses</h3>

        {data.rootCauseHypotheses.map((item, index) => (
          <p key={index} className="mt-2">
            • {item.hypothesis} — {item.reasoning}
          </p>
        ))}
      </>
    ),

    Reproduction: data.reproductionSteps.map((step) => (
      <div key={step.step} className="mb-3">
        <b>
          {step.step}. {step.action}
        </b>

        <p className="text-sm text-slate-500">
          Expected: {step.expectedResult}
          <br />
          Observed: {step.observedResult}
        </p>
      </div>
    )),

    Evidence: data.observations.map((item, index) => (
      <p key={index} className="mb-2">
        • {item.finding}{" "}
        <span className="text-slate-400">
          ({item.evidenceFile})
        </span>
      </p>
    )),

    "Debugging guidance": data.debuggingRecommendations.map((item) => (
      <p key={item.order} className="mb-3">
        #{item.order} <b>{item.action}</b> — {item.reason}
      </p>
    )),

    "Raw JSON": (
      <>
        <button
          className="btn btn-secondary mb-3"
          onClick={() => {
            navigator.clipboard.writeText(
              JSON.stringify(data, null, 2)
            );
          }}
        >
          Copy JSON
        </button>

        <pre className="overflow-auto rounded bg-slate-900 p-4 text-xs text-slate-100">
          {JSON.stringify(data, null, 2)}
        </pre>
      </>
    ),

    "Model information": (
      <div className="space-y-2">
        <p>
          Vision: {data.metadata.visionProvider} /{" "}
          {data.metadata.visionModel}
        </p>

        <p>
          Analysis: {data.metadata.analysisProvider} /{" "}
          {data.metadata.analysisModel}
        </p>

        <p>
          Reviewer: {data.metadata.reviewProvider} /{" "}
          {data.metadata.reviewModel}
        </p>

        {report.storedFile?.url && (
          <a
            className="text-primary"
            href={report.storedFile.url}
            target="_blank"
            rel="noreferrer"
          >
            Open stored ImageKit JSON report
          </a>
        )}
      </div>
    ),
  };

  return (
    <>
      <h1 className="text-2xl font-bold">{data.title}</h1>

      <div className="mt-2 space-x-2">
        <span className="badge bg-red-50 text-red-700">
          {data.classification.severity}
        </span>

        <span className="badge bg-indigo-50 text-indigo-700">
          {data.classification.priority}
        </span>

        <span className="text-sm text-slate-500">
          Confidence {data.classification.confidence}% · v{report.version}
        </span>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {Object.keys(content).map((tabName) => (
          <button
            key={tabName}
            onClick={() => setTab(tabName)}
            className={`btn ${
              tab === tabName ? "btn-primary" : "btn-secondary"
            }`}
          >
            {tabName}
          </button>
        ))}
      </div>

      <section className="card mt-4 p-6">
        {content[tab]}
      </section>
    </>
  );
}