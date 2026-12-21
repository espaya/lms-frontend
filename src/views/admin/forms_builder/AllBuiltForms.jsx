import { useCallback, useEffect, useState } from "react";
import Cookies from "js-cookie";

import MyHeader from "../../../components/MyHeader";
import Sidebar from "../../../components/Sidebar";
import { formatDate } from "../../../utils/DateFormatter";

const API_URL = import.meta.env.VITE_API_URL;
const PER_PAGE = 10;

const statusStyles = {
  draft: "badge bg-info",
  published: "badge bg-success",
  archived: "badge bg-warning text-dark",
};

function getPaginator(response) {
  // Supports Laravel paginator responses:
  // { data: { current_page, data: [...] } }
  // and direct paginator responses:
  // { current_page, data: [...] }

  const paginator = response?.data?.data ? response.data : response;

  return {
    forms: Array.isArray(paginator?.data) ? paginator.data : [],
    currentPage: paginator?.current_page ?? 1,
    lastPage: paginator?.last_page ?? 1,
    total: paginator?.total ?? 0,
    from: paginator?.from ?? 0,
    to: paginator?.to ?? 0,
  };
}

export default function AllBuiltForms() {
  const [forms, setForms] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState({
    currentPage: 1,
    lastPage: 1,
    total: 0,
    from: 0,
    to: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(null);

  const fetchForms = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("auth_token");
      const csrfToken = Cookies.get("XSRF-TOKEN");

      const url = new URL(API_URL);

      url.search = new URLSearchParams({
        ...(search.trim() && { search: search.trim() }),
        ...(category && { category }),
        ...(status && { status }),
        page: String(page),
        per_page: String(PER_PAGE),
      }).toString();

      const response = await fetch(`${API_URL}/api/forms/list`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "X-XSRF-TOKEN": decodeURIComponent(csrfToken),
        },
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message || "Unable to load forms. Please try again.",
        );
      }

      const result = getPaginator(data);

      setForms(result.forms);

      setPagination({
        currentPage: result.currentPage,
        lastPage: result.lastPage,
        total: result.total,
        from: result.from,
        to: result.to,
      });
    } catch (err) {
      console.error("Failed to load forms:", err);

      setForms([]);

      setError(err.message || "Unable to load forms. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [search, category, status, page]);

  useEffect(() => {
    fetchForms();
  }, [fetchForms]);

  // Reset pagination whenever filters change.
  const handleSearchChange = (value) => {
    setSearch(value);
    setPage(1);
  };

  const handleCategoryChange = (value) => {
    setCategory(value);
    setPage(1);
  };

  const handleStatusChange = (value) => {
    setStatus(value);
    setPage(1);
  };

  const handleArchive = async (form) => {
    if (form.status === "archived") return;

    const confirmed = window.confirm(
      `Are you sure you want to archive "${form.title}"?`,
    );

    if (!confirmed) return;

    setActionLoading(form.id);

    try {
      await axios.patch(
        `${API_URL}/${form.id}`,
        { status: "archived" },
        {
          headers: {
            Accept: "application/json",
          },
          withCredentials: true,
        },
      );

      await fetchForms();
    } catch (err) {
      console.error("Failed to archive form:", err);

      window.alert(
        err.response?.data?.message || "Unable to archive this form.",
      );
    } finally {
      setActionLoading(null);
    }
  };

  const goToPage = (nextPage) => {
    if (nextPage < 1 || nextPage > pagination.lastPage) return;
    setPage(nextPage);
  };

  const renderPagination = () => {
    if (pagination.lastPage <= 1) return null;

    const pages = [];
    const start = Math.max(1, pagination.currentPage - 2);
    const end = Math.min(pagination.lastPage, pagination.currentPage + 2);

    for (let number = start; number <= end; number++) {
      pages.push(number);
    }

    return (
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mt-4">
        <div className="text-muted small">
          Showing {pagination.from}–{pagination.to} of {pagination.total} forms
        </div>

        <nav aria-label="Forms pagination">
          <ul className="pagination pagination-sm mb-0">
            <li
              className={`page-item ${
                pagination.currentPage === 1 ? "disabled" : ""
              }`}
            >
              <button
                type="button"
                className="page-link"
                onClick={() => goToPage(pagination.currentPage - 1)}
                disabled={pagination.currentPage === 1}
              >
                Previous
              </button>
            </li>

            {start > 1 && (
              <>
                <li className="page-item">
                  <button
                    type="button"
                    className="page-link"
                    onClick={() => goToPage(1)}
                  >
                    1
                  </button>
                </li>
                {start > 2 && (
                  <li className="page-item disabled">
                    <span className="page-link">…</span>
                  </li>
                )}
              </>
            )}

            {pages.map((number) => (
              <li
                key={number}
                className={`page-item ${
                  number === pagination.currentPage ? "active" : ""
                }`}
              >
                <button
                  type="button"
                  className="page-link"
                  onClick={() => goToPage(number)}
                >
                  {number}
                </button>
              </li>
            ))}

            {end < pagination.lastPage && (
              <>
                {end < pagination.lastPage - 1 && (
                  <li className="page-item disabled">
                    <span className="page-link">…</span>
                  </li>
                )}
                <li className="page-item">
                  <button
                    type="button"
                    className="page-link"
                    onClick={() => goToPage(pagination.lastPage)}
                  >
                    {pagination.lastPage}
                  </button>
                </li>
              </>
            )}

            <li
              className={`page-item ${
                pagination.currentPage === pagination.lastPage ? "disabled" : ""
              }`}
            >
              <button
                type="button"
                className="page-link"
                onClick={() => goToPage(pagination.currentPage + 1)}
                disabled={pagination.currentPage === pagination.lastPage}
              >
                Next
              </button>
            </li>
          </ul>
        </nav>
      </div>
    );
  };

  return (
    <div id="main-wrapper">
      <MyHeader />
      <Sidebar />

      <div className="content-body">
        <div className="container">
          {/* Page title */}
          <div className="page-title">
            <div className="row align-items-center justify-content-between">
              <div className="col-md-6">
                <div className="page-title-content">
                  <h3>All Forms</h3>
                  <p className="mb-2">
                    Manage, organize and monitor your created forms.
                  </p>
                </div>
              </div>

              <div className="col-auto">
                <div className="breadcrumbs">
                  <a href="/">Home</a>
                  <span>
                    <i className="ri-arrow-right-s-line" />
                  </span>
                  <a href="#">All Forms</a>
                </div>
              </div>
            </div>
          </div>

          {/* Summary */}
          <div className="row mb-4">
            <div className="col-xl-3 col-md-6">
              <div className="card">
                <div className="card-body">
                  <div className="d-flex justify-content-between align-items-center">
                    <div>
                      <p className="text-muted mb-1">Total Forms</p>
                      <h3 className="mb-0">
                        {pagination.total.toLocaleString()}
                      </h3>
                    </div>
                    <div className="icon-box bg-primary-light">
                      <i className="ri-file-list-3-line fs-3 text-primary" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Forms table */}
          <div className="row">
            <div className="col-12">
              <div className="card transparent">
                <div className="card-body">
                  {/* Toolbar */}
                  <div className="row align-items-center g-3 mb-4">
                    <div className="col-lg-5 col-md-6">
                      <div className="input-group">
                        <span className="input-group-text">
                          <i className="ri-search-line" />
                        </span>
                        <input
                          type="search"
                          className="form-control"
                          placeholder="Search forms by title or slug..."
                          value={search}
                          onChange={(e) => handleSearchChange(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="col-lg-3 col-md-3">
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Filter by category"
                        value={category}
                        onChange={(e) => handleCategoryChange(e.target.value)}
                      />
                    </div>

                    <div className="col-lg-2 col-md-3">
                      <select
                        className="form-select"
                        value={status}
                        onChange={(e) => handleStatusChange(e.target.value)}
                      >
                        <option value="">All statuses</option>
                        <option value="draft">Draft</option>
                        <option value="published">Published</option>
                        <option value="archived">Archived</option>
                      </select>
                    </div>

                    <div className="col-lg-2">
                      <button
                        type="button"
                        className="btn btn-outline-secondary w-100"
                        onClick={() => {
                          setSearch("");
                          setCategory("");
                          setStatus("");
                          setPage(1);
                        }}
                      >
                        <i className="ri-refresh-line me-1" />
                        Reset
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div className="alert alert-danger d-flex justify-content-between align-items-center">
                      <span>{error}</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={fetchForms}
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  <div className="table-responsive">
                    <table className="table table-hover align-middle">
                      <thead>
                        <tr>
                          <th>Form</th>
                          <th>Category</th>
                          <th>Version</th>
                          <th>Status</th>
                          <th>Created</th>
                          <th className="text-end">Actions</th>
                        </tr>
                      </thead>

                      <tbody>
                        {loading ? (
                          <tr>
                            <td colSpan="6" className="text-center py-5">
                              <div
                                className="spinner-border spinner-border-sm text-primary me-2"
                                role="status"
                              />
                              Loading forms...
                            </td>
                          </tr>
                        ) : forms.length === 0 ? (
                          <tr>
                            <td colSpan="6" className="text-center py-5">
                              <i className="ri-file-list-3-line fs-1 text-muted d-block mb-2" />
                              <h6>No forms found</h6>
                              <p className="text-muted mb-0">
                                Create a form or adjust your search filters.
                              </p>
                            </td>
                          </tr>
                        ) : (
                          forms.map((form) => (
                            <tr key={form.id}>
                              <td>
                                <div className="d-flex flex-column">
                                  <strong>{form.title}</strong>
                                  <small className="text-muted">
                                    {form.slug}
                                  </small>
                                </div>
                              </td>

                              <td>{form.category || "Uncategorized"}</td>

                              <td>
                                {form.current_published_version?.version_number
                                  ? `v${form.current_published_version.version_number}`
                                  : "Not published"}
                              </td>

                              <td>
                                <span
                                  className={
                                    statusStyles[form.status] ||
                                    "badge bg-secondary"
                                  }
                                >
                                  {form.status.toUpperCase() || "Unknown"}
                                </span>
                              </td>

                              <td>{formatDate(form.created_at)}</td>

                              <td className="text-end">
                                <div className="dropdown">
                                  <button
                                    className="btn btn-sm btn-success"
                                    type="button"
                                    data-bs-toggle="dropdown"
                                    aria-expanded="false"
                                  >
                                    <i className="ri-more-2-fill" />
                                  </button>

                                  <ul className="dropdown-menu dropdown-menu-end">
                                    <li>
                                      <a
                                        className="dropdown-item"
                                        href={`/admin/dashboard/forms/${form.id}`}
                                      >
                                        <i className="ri-eye-line me-2" />
                                        View
                                      </a>
                                    </li>

                                    <li>
                                      <a
                                        className="dropdown-item"
                                        href={`/admin/dashboard/forms/${form.id}/edit`}
                                      >
                                        <i className="ri-edit-line me-2" />
                                        Edit
                                      </a>
                                    </li>

                                    {form.status !== "archived" && (
                                      <>
                                        <li>
                                          <hr className="dropdown-divider" />
                                        </li>
                                        <li>
                                          <button
                                            type="button"
                                            className="dropdown-item text-danger"
                                            disabled={actionLoading === form.id}
                                            onClick={() => handleArchive(form)}
                                          >
                                            {actionLoading === form.id ? (
                                              <span className="spinner-border spinner-border-sm me-2" />
                                            ) : (
                                              <i className="ri-archive-line me-2" />
                                            )}
                                            Archive
                                          </button>
                                        </li>
                                      </>
                                    )}
                                  </ul>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {!loading && renderPagination()}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
