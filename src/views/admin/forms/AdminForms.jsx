import React, { useEffect, useState, useRef } from "react";
import Sidebar from "../../../components/Sidebar";
import Cookies from "js-cookie";
import Pagination from "../../../components/Pagination";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { formatDate } from "../../../utils/DateFormatter";
import MyHeader from "../../../components/MyHeader";
import { PATHS } from "../../../router";
import Swal from "sweetalert2";

export default function AdminForms() {
  const [forms, setForms] = useState([]);
  const [pagination, setPagination] = useState({
    current_page: 1,
    last_page: 1,
    total: 0,
    per_page: 10,
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const apiBase = import.meta.env.VITE_API_URL;

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Read page from URL (?page=2), default to 1
  const pageFromUrl = parseInt(searchParams.get("page"), 10) || 1;

  // Used to ensure the initial load fires only once per page URL change
  const isInitialMount = useRef(true);

  // Cache duration: 5 minutes (in milliseconds)
  const CACHE_DURATION = 5 * 60 * 1000;

  // Helper function to clear the cache (e.g., after a deletion)
  const clearCache = () => {
    Object.keys(sessionStorage).forEach((key) => {
      if (key.startsWith("admin_forms_cache_")) {
        sessionStorage.removeItem(key);
      }
    });
  };

  const fetchForms = async (page = 1, forceFetch = false) => {
    const cacheKey = `admin_forms_cache_${page}`;

    // 1. Check cache first (unless forcing a fetch)
    if (!forceFetch) {
      const cachedData = sessionStorage.getItem(cacheKey);
      if (cachedData) {
        const { data, timestamp } = JSON.parse(cachedData);
        if (Date.now() - timestamp < CACHE_DURATION) {
          setForms(data.forms);
          setPagination(data.pagination);
          setLoading(false);
          return; // Exit early, don't hit the database
        }
      }
    }

    // 2. Fetch from database
    setLoading(true);
    setErrors({});

    try {
      await fetch(`${apiBase}/sanctum/csrf-cookie`, {
        credentials: "include",
      });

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
        },
      );

      const data = await response.json();

      if (!response.ok) {
        setErrors({ general: data.message || "Failed to fetch forms" });
        return;
      }

      const newPagination = {
        current_page: data.pagination.current_page,
        last_page: data.pagination.last_page,
        total: data.pagination.total,
        per_page: data.pagination.per_page,
      };

      setForms(data.data);
      setPagination(newPagination);

      // 3. Save to cache
      sessionStorage.setItem(
        cacheKey,
        JSON.stringify({
          data: { forms: data.data, pagination: newPagination },
          timestamp: Date.now(),
        }),
      );
    } catch (err) {
      setErrors({ general: err.message || "Failed to fetch forms" });
    } finally {
      setLoading(false);
    }
  };

  // Fetch whenever the URL page changes
  useEffect(() => {
    // Prevent double-fetching in React 18 Strict Mode in development
    if (isInitialMount.current) {
      isInitialMount.current = false;
      fetchForms(pageFromUrl);
    } else {
      fetchForms(pageFromUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiBase, pageFromUrl]);

  const handlePageChange = (page) => {
    setSearchParams({ page: String(page) });
  };

  const deleteDocument = async (formId) => {
    const confirmResult = await Swal.fire({
      title: "Are you sure?",
      text: "You won't be able to revert this!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, delete it!",
    });

    const formID = parseInt(formId);

    if (confirmResult.isConfirmed) {
      try {
        await fetch(`${apiBase}/sanctum/csrf-cookie`, {
          credentials: "include",
        });

        const response = await fetch(
          `${apiBase}/api/admin/dashboard/delete-form/${formID}`,
          {
            credentials: "include",
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${localStorage.getItem("auth_token")}`,
            },
          },
        );

        const data = await response.json();

        if (!response.ok) {
          Swal.fire(
            "Error",
            data.message || "Failed to delete document",
            "error",
          );
          return;
        }

        Swal.fire("Deleted!", "The document has been deleted.", "success");

        // 🚨 Clear the cache because data has changed
        clearCache();

        // If we just deleted the last item on a page, go back one page
        const isLastItemOnPage = forms.length === 1 && pageFromUrl > 1;
        if (isLastItemOnPage) {
          handlePageChange(pageFromUrl - 1);
        } else {
          // Force fetch to get the updated list bypassing cache
          fetchForms(pageFromUrl, true);
        }
      } catch (err) {
        Swal.fire("Error", err.message || "Failed to delete document", "error");
      }
    }
  };

  // ... REST OF YOUR RETURN STATEMENT REMAINS EXACTLY THE SAME ...
  return (
    <>
      <title>Forms & Documents - 1staccess Home Care</title>

      <div id="main-wrapper">
        <MyHeader />
        <Sidebar />
        <div className="content-body">
          <div className="container">
            <div className="page-title">
              <div className="row align-items-center justify-content-between">
                <div className="col-md-6">
                  <div className="page-title-content">
                    <h3>Forms & Documents</h3>
                    <p className="mb-2">
                      Manage and upload employee forms here
                    </p>
                  </div>
                </div>
                <div className="col-auto">
                  <div className="breadcrumbs">
                    <a href="#">Home </a>
                    <span>
                      <i className="ri-arrow-right-s-line" />
                    </span>
                    <a href="#">Forms & Documents</a>
                  </div>
                  <Link
                    to={PATHS.ADMIN_UPLOAD_FORMS}
                    className="btn btn-primary mt-10"
                  >
                    Upload
                  </Link>
                </div>
              </div>
            </div>

            {errors?.general && (
              <div className="alert alert-danger">{errors?.general}</div>
            )}

            <div className="row">
              <div className="col-xl-8 col-lg-8 mx-auto">
                <div className="card transparent">
                  <div className="card-body">
                    {loading ? (
                      <div className="text-center my-5">
                        <div className="spinner-border" role="status">
                          <span className="visually-hidden">Loading...</span>
                        </div>
                      </div>
                    ) : (
                      <>
                        {forms.length > 0 ? (
                          forms.map((form) => (
                            <div
                              key={form.id}
                              className="bg-white py-12 px-12 rounded d-flex mb-20 justify-content-between align-items-center shadow-sm"
                            >
                              <div className="payout-icon bg-primary-lighten text-primary">
                                <i className="ri-file-text-line fs-24" />
                              </div>
                              <div className="flex-grow-1 ms-3">
                                <h5 className="mb-1">{form.form_name}</h5>
                                <p className="mb-1">
                                  {formatDate(form.created_at)}
                                </p>
                              </div>
                              <div>
                                <Link
                                  to={`${apiBase}/storage/${form.document_path}`}
                                  title="View document"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <i className="ri-eye-line fs-24" />
                                </Link>
                              </div>
                              <div>
                                <a
                                  title="Delete document"
                                  href="#"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    deleteDocument(form.id);
                                  }}
                                >
                                  <i
                                    className="ri-delete-bin-line fs-24"
                                    style={{ color: "#dc3545" }}
                                  />
                                </a>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="alert alert-info text-center">
                            No forms uploaded yet.
                          </div>
                        )}

                        <Pagination
                          currentPage={pagination.current_page}
                          lastPage={pagination.last_page}
                          total={pagination.total}
                          perPage={pagination.per_page}
                          onPageChange={handlePageChange}
                        />
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}