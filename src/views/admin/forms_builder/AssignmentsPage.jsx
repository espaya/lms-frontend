import React, { useCallback, useEffect, useMemo, useState } from "react";
import MyHeader from "../../../components/MyHeader";
import Sidebar from "../../../components/Sidebar";
import {
  readAdminStore,
  writeAdminStore,
} from "../../../components/form_builder_components/utils/adminStore";
import {
  getApiErrorMessage,
  listForms,
} from "../../../components/form_builder_components/utils/formBuilderApi";
import "../../../components/form_builder_components/styles/form-builder.css";

const getLatestPublishedVersion = (form) =>
  [...(form?.versions || [])]
    .reverse()
    .find((version) => version.status === "published") || null;

export default function AssignmentsPage() {
  const [db, setDb] = useState(readAdminStore);
  const [publishedForms, setPublishedForms] = useState([]);
  const [loadingForms, setLoadingForms] = useState(true);
  const [formsError, setFormsError] = useState("");
  const [formId, setFormId] = useState("");
  const [targetType, setTargetType] = useState("user");
  const [target, setTarget] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => writeAdminStore(db), [db]);

  const fetchPublishedForms = useCallback(async () => {
    setLoadingForms(true);
    setFormsError("");
    try {
      const result = await listForms({ status: "published", per_page: 100 });
      const records = Array.isArray(result) ? result : result?.data || [];
      setPublishedForms(records.filter((form) => form.status === "published"));
    } catch (err) {
      setFormsError(getApiErrorMessage(err));
      setPublishedForms([]);
    } finally {
      setLoadingForms(false);
    }
  }, []);

  useEffect(() => {
    fetchPublishedForms();
  }, [fetchPublishedForms]);

  const selectedForm = useMemo(
    () => publishedForms.find((form) => String(form.id) === String(formId)),
    [publishedForms, formId],
  );

  const add = () => {
    setError("");
    setNotice("");
    if (!formId || !selectedForm) {
      setError("Select a published form.");
      return;
    }
    if (!target.trim()) {
      setError("Enter a user, role, group, or audience identifier.");
      return;
    }
    if (dueDate) {
      const due = new Date(`${dueDate}T00:00:00`);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (Number.isNaN(due.getTime()) || due < today) {
        setError("The due date cannot be earlier than today.");
        return;
      }
    }

    const normalizedTarget = target.trim();
    const duplicate = db.assignments.some(
      (assignment) =>
        assignment.status === "active" &&
        String(assignment.formId) === String(formId) &&
        assignment.targetType === targetType &&
        assignment.target.trim().toLowerCase() ===
          normalizedTarget.toLowerCase(),
    );
    if (duplicate) {
      setError("An active assignment already exists for this form and target.");
      return;
    }

    const publishedVersion = getLatestPublishedVersion(selectedForm);
    const assignment = {
      id: `assignment_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      formId: selectedForm.id,
      formTitle: selectedForm.title,
      versionId:
        publishedVersion?.id || selectedForm.published_version_id || null,
      version:
        publishedVersion?.version || selectedForm.published_version || null,
      targetType,
      target: normalizedTarget,
      dueDate: dueDate || null,
      status: "active",
      createdAt: new Date().toISOString(),
      storageMode: "local_preview",
    };

    setDb((current) => ({
      ...current,
      assignments: [assignment, ...(current.assignments || [])],
      auditLog: [
        {
          id: `audit_${Date.now()}`,
          action: "assignment_created_local_preview",
          entityType: "assignment",
          entityId: assignment.id,
          actor: "Current admin (local preview)",
          createdAt: new Date().toISOString(),
          details: {
            formId: assignment.formId,
            targetType,
            target: normalizedTarget,
          },
        },
        ...(current.auditLog || []),
      ],
    }));
    setTarget("");
    setDueDate("");
    setNotice(
      "Assignment saved in this browser preview only. It has not been sent to the LMS backend.",
    );
  };

  const revoke = (assignmentId) => {
    setDb((current) => ({
      ...current,
      // Preserve assignment history rather than deleting the record.
      assignments: (current.assignments || []).map((assignment) =>
        assignment.id === assignmentId
          ? {
              ...assignment,
              status: "revoked",
              revokedAt: new Date().toISOString(),
            }
          : assignment,
      ),
      auditLog: [
        {
          id: `audit_${Date.now()}`,
          action: "assignment_revoked_local_preview",
          entityType: "assignment",
          entityId: assignmentId,
          actor: "Current admin (local preview)",
          createdAt: new Date().toISOString(),
        },
        ...(current.auditLog || []),
      ],
    }));
  };

  return (
    <>
      <div id="main-wrapper">
        <MyHeader />
        <Sidebar />
        <div className="content-body fb-page">
          <div className="container-fluid">
            <div className="fb-admin-header">
              <div>
                <small>FIRSTACCESS LMS / FORMS</small>
                <h2>Form assignments</h2>
                <p>Assign published form versions to LMS audiences.</p>
              </div>
              <button
                type="button"
                className="btn btn-outline-primary"
                onClick={fetchPublishedForms}
                disabled={loadingForms}
              >
                {loadingForms ? "Refreshing…" : "Refresh forms"}
              </button>
            </div>
            <div className="fb-admin-card">
              <h4>New assignment</h4>
              <p className="fb-muted">
                Published forms are loaded from the Laravel Forms API.
                Assignment records below are currently browser-preview data.
              </p>
              {formsError && (
                <p className="text-danger" role="alert">
                  Could not load published forms: {formsError}
                </p>
              )}
              {error && (
                <p className="text-danger" role="alert">
                  {error}
                </p>
              )}
              {notice && (
                <p className="text-success" role="status">
                  {notice}
                </p>
              )}
              <div className="fb-admin-form-grid">
                <label>
                  Published form
                  <select
                    className="form-control"
                    value={formId}
                    onChange={(event) => setFormId(event.target.value)}
                    disabled={loadingForms}
                  >
                    <option value="">
                      {loadingForms ? "Loading forms…" : "Select form"}
                    </option>
                    {publishedForms.map((form) => (
                      <option key={form.id} value={form.id}>
                        {form.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Assign to
                  <select
                    className="form-control"
                    value={targetType}
                    onChange={(event) => setTargetType(event.target.value)}
                  >
                    <option value="user">Specific user</option>
                    <option value="role">Role</option>
                    <option value="group">Group</option>
                    <option value="audience">LMS audience</option>
                  </select>
                </label>
                <label>
                  {targetType === "user"
                    ? "User identifier"
                    : targetType === "role"
                      ? "Role name"
                      : targetType === "group"
                        ? "Group name"
                        : "Audience name"}
                  <input
                    className="form-control"
                    value={target}
                    onChange={(event) => setTarget(event.target.value)}
                    placeholder="Enter target"
                  />
                </label>
                <label>
                  Due date
                  <input
                    className="form-control"
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                  />
                </label>
              </div>
              <button
                type="button"
                className="btn btn-primary mt-3"
                onClick={add}
                disabled={loadingForms || !publishedForms.length}
              >
                Create preview assignment
              </button>
              {!loadingForms && !publishedForms.length && !formsError && (
                <p className="fb-muted">
                  No published forms were returned by the API.
                </p>
              )}
            </div>
            <div className="fb-admin-table">
              <h4>
                Assignments{" "}
                <small className="fb-muted">
                  ({db.assignments.length} local preview records)
                </small>
              </h4>
              <table className="table">
                <thead>
                  <tr>
                    <th>Form</th>
                    <th>Target</th>
                    <th>Version</th>
                    <th>Due</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(db.assignments || []).map((assignment) => (
                    <tr key={assignment.id}>
                      <td>{assignment.formTitle || "Form"}</td>
                      <td>
                        {assignment.targetType}: {assignment.target}
                      </td>
                      <td>
                        {assignment.version
                          ? `v${assignment.version}`
                          : assignment.versionId || "—"}
                      </td>
                      <td>{assignment.dueDate || "—"}</td>
                      <td>
                        <span className={`fb-status ${assignment.status}`}>
                          {assignment.status}
                        </span>
                      </td>
                      <td>
                        {assignment.status === "active" && (
                          <button
                            type="button"
                            onClick={() => revoke(assignment.id)}
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!db.assignments.length && (
                    <tr>
                      <td colSpan="6">
                        No assignments created in this browser preview.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
