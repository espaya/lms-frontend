import React, { useEffect, useMemo, useState } from "react";
import MyHeader from "../../../components/MyHeader";
import Sidebar from "../../../components/Sidebar";
import {
  readAdminStore,
  writeAdminStore,
} from "../../../components/form_builder_components/utils/adminStore";
import "../../../components/form_builder_components/styles/form-builder.css";
import useModalFocus from "../../../components/form_builder_components/utils/useModalFocus";

const REVIEWABLE_STATUSES = new Set(["submitted", "pending", "changes_requested"]);

export default function SubmissionReviewPage() {
  const [db, setDb] = useState(readAdminStore);
  const [selectedId, setSelectedId] = useState(null);
  const reviewDialogRef = React.useRef(null);
  useModalFocus(Boolean(selectedId), reviewDialogRef, () => setSelectedId(null));
  const [comment, setComment] = useState("");
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  useEffect(() => writeAdminStore(db), [db]);

  const rows = useMemo(() => {
    const submissions = db.submissions || [];
    return filter === "all" ? submissions : submissions.filter((submission) => submission.status === filter);
  }, [db.submissions, filter]);

  const selected = (db.submissions || []).find((submission) => submission.id === selectedId) || null;

  const decide = (status) => {
    if (!selected) return;
    setError("");
    if (!REVIEWABLE_STATUSES.has(selected.status)) {
      setError("This submission has already received a final review decision.");
      return;
    }
    if (status === "changes_requested" && !comment.trim()) {
      setError("Add a comment explaining the changes requested.");
      return;
    }
    const reviewedAt = new Date().toISOString();
    const reviewer = "Current admin (local preview)";
    const decision = {
      status,
      comment: comment.trim(),
      reviewedAt,
      reviewer,
    };
    setDb((current) => ({
      ...current,
      submissions: (current.submissions || []).map((submission) =>
        submission.id === selected.id
          ? {
              ...submission,
              status,
              reviewComment: comment.trim(),
              reviewedAt,
              reviewer,
              reviewHistory: [...(submission.reviewHistory || []), decision],
            }
          : submission
      ),
      auditLog: [{
        id: `audit_${Date.now()}`,
        action: `submission_${status}_local_preview`,
        entityType: "submission",
        entityId: selected.id,
        actor: reviewer,
        createdAt: reviewedAt,
        details: { comment: comment.trim() },
      }, ...(current.auditLog || [])],
    }));
    setSelectedId(null);
    setComment("");
  };

  const closeReview = () => {
    setSelectedId(null);
    setComment("");
    setError("");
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
              <span className="fb-muted">Browser preview data only</span>
            </div>
            <div className="fb-admin-toolbar">
              <label>
                Filter submissions
                <select className="form-control" value={filter} onChange={(event) => setFilter(event.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="submitted">Submitted</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="changes_requested">Changes requested</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>
            </div>
            <div className="fb-admin-table">
              <table className="table">
                <thead><tr><th>Submission</th><th>Form</th><th>Submitted</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {rows.map((submission) => (
                    <tr key={submission.id}>
                      <td>{submission.id}</td>
                      <td>{submission.formTitle || "Form"}</td>
                      <td>{submission.submittedAt ? new Date(submission.submittedAt).toLocaleString() : "—"}</td>
                      <td><span className={`fb-status ${submission.status}`}>{submission.status}</span></td>
                      <td><button type="button" onClick={() => { setSelectedId(submission.id); setComment(submission.reviewComment || ""); setError(""); }}>Review</button></td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan="5">No submissions match this filter in the browser preview.</td></tr>}
                </tbody>
              </table>
            </div>
            {selected && (
              <div className="fb-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeReview(); }}>
                <div ref={reviewDialogRef} tabIndex={-1} className="fb-admin-modal" role="dialog" aria-modal="true" aria-labelledby="submission-review-title">
                  <h3 id="submission-review-title">Review submission</h3>
                  <p>{selected.formTitle || "Form"} · {selected.id}</p>
                  <p className="fb-muted">Submitted: {selected.submittedAt ? new Date(selected.submittedAt).toLocaleString() : "—"} · Version: {selected.version || selected.versionId || "Not recorded"}</p>
                  <h5>Response data</h5>
                  <pre>{JSON.stringify(selected.answers || {}, null, 2)}</pre>
                  {selected.reviewHistory?.length > 0 && (
                    <>
                      <h5>Review history</h5>
                      <ol>
                        {selected.reviewHistory.map((entry, index) => (
                          <li key={`${entry.reviewedAt || index}-${index}`}>
                            <strong>{entry.status}</strong> — {entry.reviewedAt ? new Date(entry.reviewedAt).toLocaleString() : "—"}
                            {entry.comment ? <p>{entry.comment}</p> : null}
                          </li>
                        ))}
                      </ol>
                    </>
                  )}
                  {error && <p className="text-danger" role="alert">{error}</p>}
                  <label>
                    Reviewer comments
                    <textarea className="form-control" value={comment} onChange={(event) => setComment(event.target.value)} />
                  </label>
                  <div className="fb-modal-actions">
                    <button type="button" onClick={closeReview}>Close</button>
                    {REVIEWABLE_STATUSES.has(selected.status) ? (
                      <>
                        <button type="button" onClick={() => decide("changes_requested")}>Request changes</button>
                        <button type="button" className="btn btn-danger" onClick={() => decide("rejected")}>Reject</button>
                        <button type="button" className="btn btn-primary" onClick={() => decide("approved")}>Approve</button>
                      </>
                    ) : <span className="fb-muted">Final decision recorded.</span>}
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
