import React, { useEffect, useState } from "react";
import MyHeader from "../../../components/MyHeader";
import Sidebar from "../../../components/Sidebar";
import {
  readAdminStore,
  writeAdminStore,
} from "../../../components/form_builder_components/utils/adminStore";
import "../../../components/form_builder_components/styles/form-builder.css";
export default function SubmissionReviewPage() {
  const [db, setDb] = useState(readAdminStore);
  const [selected, setSelected] = useState(null);
  const [comment, setComment] = useState("");
  useEffect(() => writeAdminStore(db), [db]);
  const rows = db.submissions;
  const decide = (status) => {
    if (!selected) return;
    setDb((d) => ({
      ...d,
      submissions: d.submissions.map((s) =>
        s.id === selected.id
          ? {
              ...s,
              status,
              reviewComment: comment,
              reviewedAt: new Date().toISOString(),
              reviewHistory: [
                ...(s.reviewHistory || []),
                {
                  status,
                  comment,
                  reviewedAt: new Date().toISOString(),
                  reviewer: "Current admin (local preview)",
                },
              ],
            }
          : s,
      ),
    }));
    setSelected(null);
    setComment("");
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
                <h2>Submission review</h2>
                <p>Review responses and record approval decisions.</p>
              </div>
            </div>
            <div className="fb-admin-table">
              <table className="table">
                <thead>
                  <tr>
                    <th>Submission</th>
                    <th>Form</th>
                    <th>Submitted</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => (
                    <tr key={s.id}>
                      <td>{s.id}</td>
                      <td>{s.formTitle || "Form"}</td>
                      <td>
                        {s.submittedAt
                          ? new Date(s.submittedAt).toLocaleString()
                          : "—"}
                      </td>
                      <td>
                        <span className={`fb-status ${s.status}`}>
                          {s.status}
                        </span>
                      </td>
                      <td>
                        <button onClick={() => setSelected(s)}>Review</button>
                      </td>
                    </tr>
                  ))}
                  {!rows.length && (
                    <tr>
                      <td colSpan="5">
                        No submissions are available in this browser workspace.
                        Live submissions will appear when connected to the API.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {selected && (
              <div className="fb-modal-backdrop">
                <div className="fb-admin-modal">
                  <h3>Review submission</h3>
                  <p>
                    {selected.formTitle} · {selected.id}
                  </p>
                  <h5>Response data</h5>
                  <pre>{JSON.stringify(selected.answers || {}, null, 2)}</pre>
                  <label>
                    Reviewer comments
                    <textarea
                      className="form-control"
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                    />
                  </label>
                  <div className="fb-modal-actions">
                    <button onClick={() => setSelected(null)}>Close</button>
                    <button onClick={() => decide("changes_requested")}>
                      Request changes
                    </button>
                    <button
                      className="btn btn-danger"
                      onClick={() => decide("rejected")}
                    >
                      Reject
                    </button>
                    <button
                      className="btn btn-primary"
                      onClick={() => decide("approved")}
                    >
                      Approve
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
