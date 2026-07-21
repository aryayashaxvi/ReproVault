import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import api from "../api/axios";
import useAuth from "../hooks/useAuth";

export function AuthPage({ register = false }) {
  const navigate = useNavigate();

  const {
    user,
    setUser,
    loading,
  } = useAuth();

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirm: "",
  });

  const [busy, setBusy] = useState(false);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center text-slate-600">
        Checking your session...
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previousForm) => ({
      ...previousForm,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (register && form.password !== form.confirm) {
      toast.error("Passwords do not match.");
      return;
    }

    try {
      setBusy(true);

      const endpoint = register
        ? "/auth/register"
        : "/auth/login";

      const response = await api.post(endpoint, form);

      setUser(response.data.data.user);

      toast.success(
        register
          ? "Account created successfully."
          : "Logged in successfully."
      );

      navigate("/dashboard");
    } catch (error) {
      console.error("Authentication error:", error);

      toast.error(
        error.response?.data?.message ||
          "Unable to continue. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center p-4">
      <form
        onSubmit={handleSubmit}
        className="card w-full max-w-md p-7"
      >
        <Link to="/" className="font-bold text-primary">
          ← ReproVault
        </Link>

        <h1 className="mt-5 text-2xl font-bold">
          {register
            ? "Create your workspace"
            : "Welcome back"}
        </h1>

        <p className="mb-6 text-sm text-slate-500">
          Turn bug evidence into actionable investigations.
        </p>

        {register && (
          <input
            className="input mb-3"
            name="name"
            placeholder="Name"
            value={form.name}
            onChange={handleChange}
            required
          />
        )}

        <input
          className="input mb-3"
          name="email"
          type="email"
          placeholder="Email"
          value={form.email}
          onChange={handleChange}
          required
        />

        <input
          className="input mb-3"
          name="password"
          type="password"
          placeholder="Password"
          value={form.password}
          onChange={handleChange}
          required
        />

        {register && (
          <input
            className="input mb-4"
            name="confirm"
            type="password"
            placeholder="Confirm password"
            value={form.confirm}
            onChange={handleChange}
            required
          />
        )}

        <button
          disabled={busy}
          className="btn btn-primary w-full"
          type="submit"
        >
          {busy
            ? "Please wait..."
            : register
              ? "Create account"
              : "Log in"}
        </button>

        <p className="mt-4 text-center text-sm">
          {register
            ? "Already registered?"
            : "New to ReproVault?"}{" "}
          <Link
            className="text-primary"
            to={register ? "/login" : "/register"}
          >
            {register ? "Log in" : "Create account"}
          </Link>
        </p>
      </form>
    </div>
  );
}