// src/api.js
import axios from "axios";

const API = axios.create({
  baseURL: "http://localhost:3000",
});

API.interceptors.request.use((config) => {
  const token = localStorage.getItem("accessToken");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auto-refresh on 403 (expired token)
API.interceptors.response.use(
  (res) => res,
  async (err) => {
    if (err.response?.status === 403) {
      const refreshToken = localStorage.getItem("refreshToken");
      if (refreshToken) {
        try {
          const { data } = await axios.post("http://localhost:3000/token", { token: refreshToken });
          localStorage.setItem("accessToken", data.accessToken);
          err.config.headers.Authorization = `Bearer ${data.accessToken}`;
          return API(err.config);
        } catch (refreshErr) {
          localStorage.clear();
          window.location.href = "/";
        }
      }
    }
    return Promise.reject(err);
  }
);

export default API;
