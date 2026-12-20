const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

function getAuthHeaders(json = false) {
  const token = localStorage.getItem("auth_token");

  return {
    Accept: "application/json",
    ...(json ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function apiRequest(path, options = {}) {
  if (!API_BASE) {
    throw new Error("VITE_API_URL is not configured.");
  }

  const response = await fetch(`${API_BASE}/api${path}`, {
    ...options,
    headers: {
      ...getAuthHeaders(Boolean(options.body)),
      ...options.headers,
    },
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    // Non-JSON responses are handled using the HTTP status below.
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Your session has expired. Please sign in again.");
    }

    const validationMessage = payload.errors
      ? Object.values(payload.errors).flat().join(" ")
      : null;

    throw new Error(
      validationMessage || payload.message || `Request failed (${response.status}).`,
    );
  }

  return payload;
}
