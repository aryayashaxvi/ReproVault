import axios from "axios";

const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL ||
    "http://localhost:5000/api",

  withCredentials: true,

  // AI investigation can take several minutes.
  timeout: 300000,
});

export default api;