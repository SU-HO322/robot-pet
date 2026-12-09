/**
 * API client for TomoGPTchi backend.
 * Stores ONLY the JWT token in localStorage; pet & chat state always come from the server.
 */

const TOKEN_KEY = "tomogptchi_jwt";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export function extractErrorMessage(data, fallback) {
  if (!data) return fallback;
  if (typeof data.detail === "string" && data.detail.trim()) {
    return data.detail;
  }
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    return data.detail
      .map((item) => {
        const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : null;
        return field ? `${field}: ${item.msg}` : item.msg;
      })
      .join(" • ");
  }
  return fallback;
}

export async function apiRequest(url, options = {}, { onUnauthorized } = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  let res;
  try {
    res = await fetch(url, { ...options, headers });
  } catch {
    throw new Error("Network error: unable to reach the TomoGPTchi server.");
  }

  if (res.status === 401) {
    if (onUnauthorized) onUnauthorized();
    const err = new Error("Your session expired. Please log in again.");
    err.status = 401;
    throw err;
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg = extractErrorMessage(data, `Request failed (${res.status}).`);
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  return data;
}
