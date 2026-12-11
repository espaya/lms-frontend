// src/api/admin/fetchAdminForms.js
import Cookies from "js-cookie";

export const FetchUploadedForms = async (apiBase, page) => {
  await fetch(`${apiBase}/sanctum/csrf-cookie`, { credentials: "include" });

  const csrfToken = Cookies.get("XSRF-TOKEN");
  const authToken = localStorage.getItem("auth_token");

  const response = await fetch(
    `${apiBase}/api/admin/dashboard/get-forms?page=${page}`,
    {
      credentials: "include",
      method: "GET",
      headers: {
        Authorization: `Bearer ${authToken}`,
        "X-XSRF-TOKEN": csrfToken ? decodeURIComponent(csrfToken) : "",
        Accept: "application/json",
        "Content-Type": "application/json",
      },
    }
  );

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Failed to fetch forms");
  }

  // Format the response to match what the generic hook expects
  return {
    items: result.data,
    pagination: {
      current_page: result.pagination.current_page,
      last_page: result.pagination.last_page,
      total: result.pagination.total,
      per_page: result.pagination.per_page,
    },
  };
};