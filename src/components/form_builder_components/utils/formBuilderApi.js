import Cookies from "js-cookie";

const API_BASE = import.meta.env.VITE_API_URL || "";

function normalizeOperator(operator) {
  const aliases = {
    greater_or_equal: "greater_than_or_equal",
    less_or_equal: "less_than_or_equal",
  };

  return aliases[operator] || operator;
}

/**
 * Convert the visual builder's UI schema into the Laravel API schema.
 */
export function toApiSchema(form) {
  const pageKeyById = new Map(
    (form.pages || []).map((page, index) => [
      page.id,
      page.key || `page_${index + 1}`,
    ]),
  );

  const fieldKeyById = new Map(
    (form.pages || []).flatMap((page) =>
      (page.fields || []).map((field) => [field.id, field.key]),
    ),
  );

  const pages = (form.pages || []).map((page, index) => ({
    key: page.key || pageKeyById.get(page.id) || `page_${index + 1}`,
    title: page.title || `Page ${index + 1}`,
    description: page.description || "",
    order: index,

    fields: (page.fields || []).map((field, order) => ({
      ...field,
      order,
      key: field.key,
      type: field.type,

      options: Array.isArray(field.options)
        ? field.options.map((option) =>
            typeof option === "object" && option !== null
              ? option
              : {
                  label: String(option),
                  value: String(option),
                },
          )
        : field.options,
    })),
  }));

  const logic = (form.rules || [])
    .map((rule) => {
      const pageTarget =
        rule.targetType === "page" ||
        String(rule.action || "").includes("page");

      const target = pageTarget
        ? pageKeyById.get(rule.targetId)
        : fieldKeyById.get(rule.targetId);

      const actions = [];

      if (target && rule.action) {
        actions.push({
          type: rule.action,
          target,
        });
      }

      return {
        name: rule.name || "Conditional rule",

        when: {
          match: rule.logic === "OR" ? "any" : "all",

          conditions: (rule.conditions || []).map((condition) => ({
            field: condition.fieldKey,
            operator: normalizeOperator(condition.operator),
            value: condition.value ?? null,
          })),
        },

        actions,
      };
    })
    .filter((rule) => rule && rule.actions.length > 0);

  return {
    schema_version: 1,
    title: form.title || "Untitled form",
    description: form.description || "",
    category: form.category || "General",

    completion_message:
      form.completionMessage || "Thank you. Your response has been submitted.",

    settings: {
      ...(form.settings || {}),
      show_progress: form.settings?.showProgress ?? true,
      allow_review: form.settings?.allowReview ?? false,
      allow_save_resume: form.settings?.allowSaveResume ?? true,
    },

    pages,
    logic,
  };
}

/**
 * Convert the Laravel API schema back into the visual builder model.
 */
export function fromApiSchema(schema = {}) {
  const orderedPages = [...(schema.pages || [])].sort(
    (a, b) => Number(a.order ?? 0) - Number(b.order ?? 0),
  );
  const pages = orderedPages.map((page, pageIndex) => ({
    id: page.id || page.key || `page_${pageIndex + 1}`,
    key: page.key || `page_${pageIndex + 1}`,
    title: page.title || `Page ${pageIndex + 1}`,
    description: page.description || "",

    fields: [...(page.fields || [])]
      .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
      .map((field, fieldIndex) => ({
        ...field,
        id: field.id || `field_${pageIndex}_${fieldIndex}_${field.key || "field"}`,
        // Keep option objects intact: labels and submitted values may differ.
        options: Array.isArray(field.options)
          ? field.options.map((option) =>
              typeof option === "object" && option !== null
                ? { ...option }
                : { label: String(option), value: String(option) },
            )
          : field.options,
      })),
  }));

  const fieldIdByKey = new Map(
    pages.flatMap((page) => page.fields.map((field) => [field.key, field.id])),
  );

  const pageIdByKey = new Map(pages.map((page) => [page.key, page.id]));

  const rules = (schema.logic || [])
    .map((rule, index) => {
      const action = rule.actions?.[0] || {};

      const isPage = ["show_page", "hide_page", "navigate_page"].includes(action.type);

      return {
        id: `rule_${index}_${action.target || "target"}`,
        name: rule.name || `Rule ${index + 1}`,
        enabled: true,

        logic: rule.when?.match === "any" ? "OR" : "AND",

        conditions: (rule.when?.conditions || []).map((condition) => ({
          ...condition,
          fieldKey: condition.field,

          operator:
            condition.operator === "greater_than_or_equal"
              ? "greater_or_equal"
              : condition.operator === "less_than_or_equal"
                ? "less_or_equal"
                : condition.operator,

          value: condition.value ?? "",
        })),

        action: action.type,

        targetType: isPage ? "page" : "field",

        targetId: isPage
          ? pageIdByKey.get(action.target)
          : fieldIdByKey.get(action.target),

        hiddenValuePolicy: "exclude",
      };
    })
    .filter((rule) => rule.targetId);

  return {
    title: schema.title || "Untitled form",
    description: schema.description || "",
    category: schema.category || "General",

    completionMessage:
      schema.completion_message ||
      "Thank you. Your response has been submitted.",

    rules,

    settings: {
      ...(schema.settings || {}),
      showProgress:
        schema.settings?.showProgress ?? schema.settings?.show_progress ?? true,

      allowReview:
        schema.settings?.allowReview ?? schema.settings?.allow_review ?? false,

      allowSaveResume:
        schema.settings?.allowSaveResume ??
        schema.settings?.allow_save_resume ??
        true,
    },

    pages: pages.length
      ? pages
      : [
          {
            id: `page_${Date.now()}`,
            key: "page_1",
            title: "Page 1",
            description: "",
            fields: [],
          },
        ],
  };
}

/**
 * Decode the CSRF cookie safely.
 */
function getCsrfToken() {
  const csrfToken = Cookies.get("XSRF-TOKEN");

  if (!csrfToken) {
    return "";
  }

  try {
    return decodeURIComponent(csrfToken);
  } catch {
    return csrfToken;
  }
}

/**
 * Centralized Laravel API request handler.
 *
 * Authentication:
 * - Bearer token from localStorage.
 * - CSRF token from js-cookie.
 * - Native Fetch API.
 */
async function apiRequest(path, { method = "GET", body, params } = {}) {
  if (!API_BASE) {
    throw new Error(
      "VITE_API_URL is not configured. Check your frontend .env file.",
    );
  }

  // Always construct requests against the Laravel backend.
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${API_BASE}/api${normalizedPath}`);

  console.log("[FormBuilder API]", method, url.href);

  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    });
  }

  // Authentication credentials.
  const token = localStorage.getItem("auth_token");
  const csrfToken = getCsrfToken();

  const headers = {
    Accept: "application/json",
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (csrfToken) {
    headers["X-XSRF-TOKEN"] = csrfToken;
  }

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(url.toString(), {
      method,
      headers,
      credentials: "include",
      cache: method.toUpperCase() === "GET" ? "no-store" : "default",
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    const networkError = new Error(
      "Unable to reach the Laravel server. Check your backend URL and connection.",
    );

    networkError.cause = error;
    throw networkError;
  }

  const contentType = response.headers.get("content-type") || "";

  const responseData = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.text().catch(() => "");

  if (!response.ok) {
    const error = new Error(
      responseData?.message ||
        (response.status === 401
          ? "Unauthenticated. Please log in again."
          : response.status === 403
            ? "You are not authorized to perform this action."
            : response.status === 404
              ? "The requested API endpoint was not found."
              : response.status === 419
                ? "CSRF token mismatch. Refresh the page and try again."
                : `Request failed with status ${response.status}.`),
    );

    error.status = response.status;
    error.data = responseData;

    throw error;
  }

  return responseData?.data ?? responseData;
}

/* =========================================================
   FORM MANAGEMENT API
========================================================= */

/**
 * Create a new form.
 * POST /api/forms/create
 */
export async function createForm(payload) {
  return apiRequest("/forms/create", {
    method: "POST",
    body: payload,
  });
}

/**
 * Update an existing form.
 * PATCH /api/forms/{id}/update
 */
export async function updateForm(formId, payload) {
  return apiRequest(`/forms/${formId}/update`, {
    method: "PATCH",
    body: payload,
  });
}

/**
 * Save a form draft.
 * PUT /api/forms/{id}/save-draft
 */
export async function saveFormDraft(formId, schema) {
  return apiRequest(`/forms/${formId}/save-draft`, {
    method: "PUT",
    body: { schema },
  });
}

/**
 * Publish a form.
 * POST /api/forms/{id}/publish
 */
export async function publishForm(formId, schema) {
  return apiRequest(`/forms/${formId}/publish`, {
    method: "POST",
    body: { schema },
  });
}

/**
 * Retrieve a single form.
 * GET /api/forms/{id}
 */
export async function getForm(formId) {
  return apiRequest(`/forms/${formId}`);
}

/**
 * Retrieve all forms.
 * GET /api/forms/list
 */
export async function listForms(params = {}) {
  return apiRequest("/forms/list", {
    params,
  });
}

/**
 * Extract a readable Laravel API error.
 */
export function getApiErrorMessage(error) {
  const data = error?.data || error?.response?.data;

  if (data?.errors) {
    return Object.values(data.errors).flat().join("\n");
  }

  return data?.message || error?.message || "Something went wrong.";
}
