import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";

import api from "../api/axios";
import ReportHistory from "../components/bugs/ReportHistory";

const formFields = [
  {
    name: "title",
    label: "Title",
    type: "input",
    required: true,
  },
  {
    name: "description",
    label: "Bug description",
    type: "textarea",
  },
  {
    name: "expectedBehaviour",
    label: "Expected behaviour",
    type: "textarea",
  },
  {
    name: "actualBehaviour",
    label: "Actual behaviour",
    type: "textarea",
  },
  {
    name: "applicationVersion",
    label: "Application version",
    type: "input",
  },
  {
    name: "platform",
    label: "Browser or platform",
    type: "input",
  },
];

const allowedExtensions = [
  "png",
  "jpg",
  "jpeg",
  "webp",
  "txt",
  "log",
  "json",
];

function getExtension(fileName) {
  return fileName.split(".").pop().toLowerCase();
}

function getEvidenceType(extension) {
  if (["png", "jpg", "jpeg", "webp"].includes(extension)) {
    return "image";
  }

  if (extension === "json") {
    return "json";
  }

  return "text";
}

export function CreateBug() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    title: "",
    description: "",
    environment: "Other",
    expectedBehaviour: "",
    actualBehaviour: "",
    applicationVersion: "",
    platform: "",
  });

  const [submitting, setSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previousForm) => ({
      ...previousForm,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!form.title.trim()) {
      toast.error("Investigation title is required.");
      return;
    }

    try {
      setSubmitting(true);

      const response = await api.post("/bugs", form);
      const createdBug = response.data.data.bug;

      toast.success("Investigation created.");
      navigate(`/bugs/${createdBug._id}`);
    } catch (error) {
      console.error("Unable to create investigation:", error);

      toast.error(
        error.response?.data?.message ||
          "Unable to create the investigation."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">New investigation</h1>

      <p className="mt-1 text-slate-500">
        Add the bug details first. You can upload evidence next.
      </p>

      <div className="card mt-5 space-y-4 p-6">
        {formFields.map((field) => {
          if (field.type === "textarea") {
            return (
              <div key={field.name}>
                <label className="mb-1 block text-sm font-medium">
                  {field.label}
                </label>

                <textarea
                  className="input min-h-28"
                  name={field.name}
                  value={form[field.name]}
                  onChange={handleChange}
                  placeholder={field.label}
                />
              </div>
            );
          }

          return (
            <div key={field.name}>
              <label className="mb-1 block text-sm font-medium">
                {field.label}
              </label>

              <input
                className="input"
                name={field.name}
                value={form[field.name]}
                onChange={handleChange}
                placeholder={field.label}
                required={field.required}
              />
            </div>
          );
        })}

        <div>
          <label className="mb-1 block text-sm font-medium">
            Environment
          </label>

          <select
            className="input"
            name="environment"
            value={form.environment}
            onChange={handleChange}
          >
            <option value="Development">Development</option>
            <option value="Testing">Testing</option>
            <option value="Staging">Staging</option>
            <option value="Production">Production</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="btn btn-primary"
        >
          {submitting ? "Creating..." : "Create and add evidence"}
        </button>
      </div>
    </form>
  );
}

export function BugDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [bug, setBug] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [analysing, setAnalysing] = useState(false);
  const [deletingBug, setDeletingBug] = useState(false);

  const loadBug = useCallback(async () => {
    try {
      setLoading(true);

      const response = await api.get(`/bugs/${id}`);
      setBug(response.data.data.bug);
    } catch (error) {
      console.error("Unable to load investigation:", error);

      toast.error(
        error.response?.data?.message ||
          "Unable to load this investigation."
      );

      navigate("/dashboard", { replace: true });
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    loadBug();
  }, [loadBug]);

  async function uploadFiles(files) {
    const selectedFiles = Array.from(files);

    if (selectedFiles.length === 0) {
      return;
    }

    for (const selectedFile of selectedFiles) {
      const extension = getExtension(selectedFile.name);

      if (!allowedExtensions.includes(extension)) {
        toast.error(
          `${selectedFile.name} is not a supported file type.`
        );
        return;
      }

      if (selectedFile.size > 10 * 1024 * 1024) {
        toast.error(`${selectedFile.name} exceeds the 10 MB limit.`);
        return;
      }
    }

    if (bug.evidence.length + selectedFiles.length > 5) {
      toast.error("A maximum of 5 evidence files is allowed.");
      return;
    }

    try {
      setUploading(true);

      const authResponse = await api.get("/uploads/auth");
      const auth = authResponse.data.data;

      for (const selectedFile of selectedFiles) {
        const extension = getExtension(selectedFile.name);
        const formData = new FormData();

        formData.append("file", selectedFile);
        formData.append(
          "fileName",
          `${Date.now()}-${selectedFile.name}`
        );
        formData.append("token", auth.token);
        formData.append("signature", auth.signature);
        formData.append("expire", auth.expire);
        formData.append("publicKey", auth.publicKey);

        formData.append(
          "folder",
          `/reprovault/${bug.user}/bugs/${id}/evidence`
        );

        const imageKitResponse = await fetch(
          "https://upload.imagekit.io/api/v1/files/upload",
          {
            method: "POST",
            body: formData,
          }
        );

        if (!imageKitResponse.ok) {
          throw new Error(
            `ImageKit upload failed for ${selectedFile.name}.`
          );
        }

        const uploadedFile = await imageKitResponse.json();

        await api.post(`/bugs/${id}/evidence`, {
          fileId: uploadedFile.fileId,
          name: selectedFile.name,
          url: uploadedFile.url,
          thumbnailUrl: uploadedFile.thumbnailUrl || "",
          fileType: getEvidenceType(extension),
          mimeType:
            selectedFile.type || `application/${extension}`,
          size: selectedFile.size,
        });
      }

      toast.success("Evidence uploaded successfully.");
      await loadBug();
    } catch (error) {
      console.error("Evidence upload error:", error);

      toast.error(
        error.response?.data?.message ||
          error.message ||
          "Evidence upload failed."
      );
    } finally {
      setUploading(false);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleDeleteEvidence(fileId) {
    const shouldDelete = window.confirm(
      "Remove this evidence file from the investigation?"
    );

    if (!shouldDelete) {
      return;
    }

    try {
      await api.delete(
        `/bugs/${id}/evidence/${encodeURIComponent(fileId)}`
      );

      toast.success("Evidence removed.");
      await loadBug();
    } catch (error) {
      console.error("Evidence deletion error:", error);

      toast.error(
        error.response?.data?.message ||
          "Unable to remove this evidence file."
      );
    }
  }

  async function handleAnalyse() {
    if (!bug.description && bug.evidence.length === 0) {
      toast.error("Add a description or at least one evidence file first.");
      return;
    }

    try {
      setAnalysing(true);

      const response = await api.post(`/bugs/${id}/analyze`);
      const report = response.data.data.report;

      toast.success("Analysis completed.");
      await loadBug();

      navigate(`/reports/${report._id}`);
    } catch (error) {
      console.error("Analysis error:", error);

      toast.error(
        error.response?.data?.message ||
          "Analysis could not be completed."
      );

      await loadBug();
    } finally {
      setAnalysing(false);
    }
  }

  async function handleDeleteBug() {
    const shouldDelete = window.confirm(
      "Delete this investigation, all evidence, and all report versions? This cannot be undone."
    );

    if (!shouldDelete) {
      return;
    }

    try {
      setDeletingBug(true);

      const response = await api.delete(`/bugs/${id}`);
      const warning = response.data.data?.warning;

      if (warning) {
        toast.error(warning);
      } else {
        toast.success("Investigation deleted.");
      }

      navigate("/dashboard");
    } catch (error) {
      console.error("Investigation deletion error:", error);

      toast.error(
        error.response?.data?.message ||
          "Unable to delete this investigation."
      );
    } finally {
      setDeletingBug(false);
    }
  }

  if (loading) {
    return (
      <div className="card p-8 text-center text-slate-500">
        Loading investigation...
      </div>
    );
  }

  if (!bug) {
    return null;
  }

  return (
    <>
      <Link className="text-sm text-primary" to="/dashboard">
        ← Back to investigations
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{bug.title}</h1>

          <p className="mt-1 text-slate-500">
            {bug.environment} · {bug.platform || "Platform not specified"}
          </p>

          <span className="badge mt-3 bg-indigo-50 text-indigo-700">
            {bug.status}
          </span>
        </div>

        <button
          className="btn btn-primary"
          disabled={
            analysing ||
            (!bug.description && bug.evidence.length === 0)
          }
          onClick={handleAnalyse}
        >
          {analysing
            ? "Preparing evidence · analysing · reviewing..."
            : bug.status === "completed"
              ? "Generate new report version"
              : "Run AI investigation"}
        </button>
      </div>

      <section className="card mt-6 p-5">
        <h2 className="font-bold">Bug information</h2>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">
              Description
            </p>

            <p className="mt-1 whitespace-pre-wrap text-sm">
              {bug.description || "No description provided."}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">
              Application version
            </p>

            <p className="mt-1 text-sm">
              {bug.applicationVersion || "Not specified"}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">
              Expected behaviour
            </p>

            <p className="mt-1 whitespace-pre-wrap text-sm">
              {bug.expectedBehaviour || "Not specified"}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">
              Actual behaviour
            </p>

            <p className="mt-1 whitespace-pre-wrap text-sm">
              {bug.actualBehaviour || "Not specified"}
            </p>
          </div>
        </div>
      </section>

      <section className="card mt-6 p-5">
        <h2 className="font-bold">Evidence</h2>

        <p className="mt-1 text-sm text-slate-500">
          PNG, JPG, JPEG, WEBP, TXT, LOG, or JSON. Maximum 5 files,
          10 MB each.
        </p>

        <div
          className="mt-4 cursor-pointer rounded-xl border-2 border-dashed border-indigo-200 p-8 text-center text-sm text-indigo-700"
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            uploadFiles(event.dataTransfer.files);
          }}
        >
          {uploading
            ? "Uploading evidence..."
            : "Drop evidence files here or click to select files"}
        </div>

        <input
          ref={fileInputRef}
          className="hidden"
          type="file"
          multiple
          accept=".png,.jpg,.jpeg,.webp,.txt,.log,.json"
          onChange={(event) => uploadFiles(event.target.files)}
        />

        <div className="mt-4 space-y-2">
          {bug.evidence.length === 0 && (
            <p className="text-sm text-slate-500">
              No evidence uploaded yet.
            </p>
          )}

          {bug.evidence.map((evidence) => (
            <div
              key={evidence.fileId}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3 text-sm"
            >
              <div>
                <p className="font-medium">{evidence.name}</p>

                <p className="mt-1 text-xs text-slate-500">
                  {evidence.fileType} ·{" "}
                  {(evidence.size / 1024).toFixed(1)} KB
                </p>
              </div>

              <button
                className="text-sm font-medium text-red-600"
                onClick={() => handleDeleteEvidence(evidence.fileId)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      </section>

      <ReportHistory
        bugId={id}
        refreshKey={bug.updatedAt}
      />

      <section className="card mt-6 p-5">
        <h2 className="font-bold">Investigation actions</h2>

        <p className="mt-1 text-sm text-slate-500">
          Deleting an investigation also deletes its reports and attempts
          to remove its ImageKit files.
        </p>

        <button
          className="btn mt-4 bg-red-600 text-white"
          disabled={deletingBug}
          onClick={handleDeleteBug}
        >
          {deletingBug ? "Deleting..." : "Delete investigation"}
        </button>
      </section>
    </>
  );
}