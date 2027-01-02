import React, { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";
import MyHeader from "../../../components/MyHeader";
import Sidebar from "../../../components/Sidebar";
import {
  getApiErrorMessage,
  listForms,
  createForm,
  updateForm,
} from "../../../components/form_builder_components/utils/formBuilderApi";
import "../../../components/form_builder_components/styles/form-builder.css";
import useModalFocus from "../../../components/form_builder_components/utils/useModalFocus";

const PER_PAGE = 10;

export default function FormsManagement() {
  const [forms, setForms] = useState([]);
  const [query, setQuery] = useState("");
  const [show, setShow] = useState(false);
  const createDialogRef = React.useRef(null);
  useModalFocus(show, createDialogRef, () => { if (!saving) setShow(false); });
  const [showArchived, setShowArchived] = useState(false);
  const [draft, setDraft] = useState({
    title: "",
    description: "",
    category: "General",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    lastPage: 1,
    total: 0,
  });

  const fetchForms = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await listForms({
        search: query.trim() || undefined,
        status: showArchived ? "archived" : undefined,
        page,
        per_page: PER_PAGE,
      });
      setForms(result.data || []);
      setPagination({
        currentPage: result.current_page || 1,
        lastPage: result.last_page || 1,
        total: result.total || 0,
      });
    } catch (err) {
      setError(getApiErrorMessage(err));
      setForms([]);
    } finally {
      setLoading(false);
    }
  }, [query, showArchived, page]);

  useEffect(() => {
    fetchForms();
  }, [fetchForms]);

  const save = async () => {
    if (!draft.title.trim()) {
      await Swal.fire({
        icon: "warning",
        title: "Title required",
        text: "Enter a title for this form.",
      });
      return;
    }

    setSaving(true);
    try {
      const created = await createForm({
        title: draft.title.trim(),
        description: draft.description,
        category: draft.category,
      });

      setShow(false);
      setDraft({ title: "", description: "", category: "General" });
      setPage(1);
      await fetchForms();

      await Swal.fire({
        icon: "success",
        title: "Form created",
        text: "Your new form has been saved to the database.",
        timer: 1700,
        showConfirmButton: false,
      });

      if (created?.id) {
        window.location.href = `/admin/forms/builder?form=${created.id}`;
      }
    } catch (err) {
      await Swal.fire({
        icon: "error",
        title: "Could not create form",
        text: getApiErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const archive = async (form) => {
    const result = await Swal.fire({
      icon: "warning",
      title: "Archive this form?",
      text: `"${form.title}" will be archived. Its submissions and version history will remain.`,
      showCancelButton: true,
      confirmButtonText: "Archive",
      cancelButtonText: "Cancel",
    });
    if (!result.isConfirmed) return;

    try {
      await updateForm(form.id, { status: "archived" });
      await fetchForms();
      await Swal.fire({
        icon: "success",
        title: "Form archived",
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err) {
      await Swal.fire({
        icon: "error",
        title: "Archive failed",
        text: getApiErrorMessage(err),
      });
    }
  };

  const restore = async (form) => {
    try {
      await updateForm(form.id, { status: "draft" });
      await fetchForms();
      await Swal.fire({
        icon: "success",
        title: "Form restored",
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err) {
      await Swal.fire({
        icon: "error",
        title: "Restore failed",
        text: getApiErrorMessage(err),
      });
    }
  };

  const visible = forms;
  const statusClass = (status) =>
    status === "published"
      ? "fb-status published"
      : status === "archived"
        ? "fb-status archived"
        : "fb-status draft";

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
                <h2>Forms management</h2>
                <p>Create, organize and manage reusable forms.</p>
              </div>
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => setShow(true)}
              >
                + Create form
              </button>
            </div>

            <div className="fb-admin-toolbar">
              <input
                className="form-control"
                placeholder="Search forms..."
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
              />
              <label>
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(event) => {
                    setShowArchived(event.target.checked);
                    setPage(1);
                  }}
                />{" "}
                Show archived
              </label>
              <span>{pagination.total} forms</span>
            </div>

            {error && (
              <div className="alert alert-danger">
                {error}{" "}
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger ms-2"
                  onClick={fetchForms}
                >
                  Retry
                </button>
              </div>
            )}

            <div className="fb-admin-table">
              <div className="table-responsive">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Form</th>
                      <th>Category</th>
                      <th>Status</th>
                      <th>Published version</th>
                      <th>Last updated</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan="6" className="text-center py-5">
                          Loading forms...
                        </td>
                      </tr>
                    ) : visible.length ? (
                      visible.map((form) => (
                        <tr key={form.id}>
                          <td>
                            <strong>{form.title}</strong>
                            <small className="d-block text-muted">
                              {form.description || form.slug}
                            </small>
                          </td>
                          <td>{form.category || "General"}</td>
                          <td>
                            <span className={statusClass(form.status)}>
                              {form.status}
                            </span>
                          </td>
                          <td>
                            {form.current_published_version?.version_number
                              ? `v${form.current_published_version.version_number}`
                              : "—"}
                          </td>
                          <td>
                            {form.updated_at
                              ? new Date(form.updated_at).toLocaleDateString()
                              : "—"}
                          </td>
                          <td>
                            <a
                              className="btn btn-sm btn-outline-primary me-1"
                              href={`/admin/forms/builder?form=${form.id}`}
                            >
                              Edit
                            </a>
                            {form.status === "archived" ? (
                              <button
                                className="btn btn-sm btn-outline-success"
                                type="button"
                                onClick={() => restore(form)}
                              >
                                Restore
                              </button>
                            ) : (
                              <button
                                className="btn btn-sm btn-outline-danger"
                                type="button"
                                onClick={() => archive(form)}
                              >
                                Archive
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="6" className="text-center py-5">
                          No forms found. Create your first form.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {pagination.lastPage > 1 && (
              <div className="d-flex justify-content-between align-items-center mt-3">
                <small>
                  Page {pagination.currentPage} of {pagination.lastPage}
                </small>
                <div className="btn-group">
                  <button
                    className="btn btn-outline-secondary"
                    disabled={page <= 1}
                    onClick={() => setPage((value) => value - 1)}
                  >
                    Previous
                  </button>
                  <button
                    className="btn btn-outline-secondary"
                    disabled={page >= pagination.lastPage}
                    onClick={() => setPage((value) => value + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}

            {show && (
              <div className="fb-modal-backdrop">
                <div ref={createDialogRef} tabIndex={-1} className="fb-admin-modal" role="dialog" aria-modal="true" aria-labelledby="create-form-dialog-title">
                  <h3 id="create-form-dialog-title">Create form</h3>
                  <label>
                    Title
                    <input
                      className="form-control"
                      value={draft.title}
                      onChange={(event) =>
                        setDraft({ ...draft, title: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    Description
                    <textarea
                      className="form-control"
                      value={draft.description}
                      onChange={(event) =>
                        setDraft({ ...draft, description: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    Category
                    <select
                      className="form-control"
                      value={draft.category}
                      onChange={(event) =>
                        setDraft({ ...draft, category: event.target.value })
                      }
                    >
                      <option>General</option>
                      <option>Onboarding</option>
                      <option>Training</option>
                      <option>Assessment</option>
                      <option>HR</option>
                      <option>Compliance</option>
                    </select>
                  </label>
                  <div className="fb-modal-actions">
                    <button
                      type="button"
                      onClick={() => setShow(false)}
                      disabled={saving}
                    >
                      Cancel
                    </button>
                    <button
                      className="btn btn-primary"
                      type="button"
                      onClick={save}
                      disabled={saving}
                    >
                      {saving ? "Creating..." : "Create"}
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
