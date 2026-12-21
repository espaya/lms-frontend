export const ADMIN_STORE_KEY = "firstaccess.forms-admin.v2";
const EMPTY_DB = { forms: [], assignments: [], submissions: [], auditLog: [] };

export function readAdminStore() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ADMIN_STORE_KEY) || localStorage.getItem("firstaccess.forms-admin.v1") || "null");
    if (!parsed || typeof parsed !== "object") return { ...EMPTY_DB };
    return {
      ...EMPTY_DB,
      ...parsed,
      forms: Array.isArray(parsed.forms) ? parsed.forms : [],
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
    };
  } catch {
    return { ...EMPTY_DB };
  }
}

export function writeAdminStore(data) {
  localStorage.setItem(ADMIN_STORE_KEY, JSON.stringify({ ...EMPTY_DB, ...data }));
}

export function addAuditEvent(db, action, entityType, entityId, details = {}) {
  return {
    ...db,
    auditLog: [{
      id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      action, entityType, entityId, details,
      actor: "Current admin (local frontend)",
      createdAt: new Date().toISOString(),
    }, ...(db.auditLog || [])],
  };
}

export function slugify(value) {
  return String(value || "form").toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "form";
}

export function saveLocalSubmission({ form, answers, assignmentId = null, files = [] }) {
  const db = readAdminStore();
  const activeVersion = [...(form.versions || [])].reverse().find(v => v.status === "published");
  const submission = {
    id: `submission_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    formId: form.id,
    formTitle: form.title,
    versionId: activeVersion?.id || null,
    version: activeVersion?.version || null,
    assignmentId,
    answers,
    files,
    status: "submitted",
    submittedAt: new Date().toISOString(),
    reviewHistory: [],
  };
  writeAdminStore(addAuditEvent({ ...db, submissions: [submission, ...db.submissions] },
    "submission_created", "submission", submission.id, { formId: form.id }));
  return submission;
}
