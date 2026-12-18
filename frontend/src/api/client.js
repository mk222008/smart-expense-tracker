import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

// One shared axios instance for the whole app
const api = axios.create({ baseURL: API_URL });

// Attach the login token (if any) to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// If the server says the token is invalid or expired, log out
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isAuthCall = error.config?.url?.includes("/api/auth/login") ||
      error.config?.url?.includes("/api/auth/register");
    if (error.response?.status === 401 && !isAuthCall) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.dispatchEvent(new Event("auth:logout"));
    }
    return Promise.reject(error);
  }
);

// Turns an API error into a readable message for toasts
export function getErrorMessage(error, fallback = "Something went wrong") {
  const detail = error.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    // FastAPI validation errors look like: [{ msg: "..." }]
    return detail[0].msg.replace(/^Value error, /, "");
  }
  if (error.code === "ERR_NETWORK") return "Cannot reach the server";
  return fallback;
}

export default api;