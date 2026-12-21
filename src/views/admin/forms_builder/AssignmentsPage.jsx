import React, { useEffect, useState } from "react";
import MyHeader from "../../../components/MyHeader";
import Sidebar from "../../../components/Sidebar";
import {
  readAdminStore,
  writeAdminStore,
} from "../../../components/form_builder_components/utils/adminStore";
import "../../../components/form_builder_components/styles/form-builder.css";
export default function AssignmentsPage() {
  const [db, setDb] = useState(readAdminStore);
  const [formId, setFormId] = useState("");
  const [targetType, setTargetType] = useState("user");
  const [target, setTarget] = useState("");
  const [dueDate, setDueDate] = useState("");
  useEffect(() => writeAdminStore(db), [db]);
  const published = db.forms.filter((f) => f.status === "published");
  const add = () => {
    if (!formId || !target.trim()) return;
    const form = db.forms.find((f) => f.id === formId);
    setDb((d) => ({
      ...d,
      assignments: [
        {
          id: `assignment_${Date.now()}`,
          formId,
          formTitle: form?.title,
          versionId: form?.versions?.[form.versions.length - 1]?.id || null,
          targetType,
          target,
          dueDate,
          status: "active",
          createdAt: new Date().toISOString(),
        },
        ...d.assignments,
      ],
    }));
    setTarget("");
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
            </div>
            <div className="fb-admin-card">
              <h4>New assignment</h4>
              <div className="fb-admin-form-grid">
                <label>
                  Published form
                  <select
                    className="form-control"
                    value={formId}
                    onChange={(e) => setFormId(e.target.value)}
                  >
                    <option value="">Select form</option>
                    {published.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Assign to
                  <select
                    className="form-control"
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value)}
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
                    onChange={(e) => setTarget(e.target.value)}
                    placeholder="Enter target"
                  />
                </label>
                <label>
                  Due date
                  <input
                    className="form-control"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </label>
              </div>
              <button
                className="btn btn-primary mt-3"
                onClick={add}
                disabled={!published.length}
              >
                Create assignment
              </button>
              {!published.length && (
                <p className="fb-muted">Publish a form before assigning it.</p>
              )}
            </div>
            <div className="fb-admin-table">
              <h4>Assignments</h4>
              <table className="table">
                <thead>
                  <tr>
                    <th>Form</th>
                    <th>Target</th>
                    <th>Due</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {db.assignments.map((a) => (
                    <tr key={a.id}>
                      <td>{a.formTitle}</td>
                      <td>
                        {a.targetType}: {a.target}
                      </td>
                      <td>{a.dueDate || "—"}</td>
                      <td>{a.status}</td>
                      <td>
                        <button
                          onClick={() =>
                            setDb((d) => ({
                              ...d,
                              assignments: d.assignments.filter(
                                (x) => x.id !== a.id,
                              ),
                            }))
                          }
                        >
                          Revoke
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!db.assignments.length && (
                    <tr>
                      <td colSpan="5">No assignments created.</td>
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
