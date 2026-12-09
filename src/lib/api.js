import axios from "axios";

const api = axios.create({
  baseURL:
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "https://api.tukaatuexpress.com/api/v1",
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (typeof window !== "undefined") {
      const status = error?.response?.status;
      if (status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        localStorage.removeItem("permissions");
        localStorage.removeItem("menus");
        const pathname = window.location.pathname;
        if (pathname !== "/login" && pathname !== "/super-admin-login") {
          window.location.href = "/login";
        }
      } else if (status === 403) {
        window.dispatchEvent(
          new CustomEvent("auth:forbidden", {
            detail: { message: error?.response?.data?.message || "Permission denied." },
          })
        );
      }
    }

    return Promise.reject(error);
  }
);

export default api;
