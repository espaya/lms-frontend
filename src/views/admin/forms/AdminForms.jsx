import React from "react";
import Sidebar from "../../../components/Sidebar";
import Pagination from "../../../components/Pagination";
import { Link } from "react-router-dom";
import { formatDate } from "../../../utils/DateFormatter";
import MyHeader from "../../../components/MyHeader";
import { PATHS } from "../../../router";
import Swal from "sweetalert2";
import Cookies from "js-cookie";
import usePaginatedCache from "../../../hooks/usePaginatedCache";
import { FetchUploadedForms } from "../../../controller/admin/FetchUploadedForms";

export default function AdminForms() {
  const apiBase = import.meta.env.VITE_API_URL;

  // Wrap the fetch function so the generic hook doesn't need to know about apiBase
  const fetcher = (page) => FetchUploadedForms(apiBase, page);

  const {
    data: forms,
    pagination,
    errors,
    loading,
    pageFromUrl,
    handlePageChange,
    fetchData,
    clearCache,
  } = usePaginatedCache({
    cacheKeyPrefix: "admin_forms_cache",
    fetchFunction: fetcher, // 👈 Pass specific fetcher here
  });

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

    if (confirmResult.isConfirmed) {
      try {
        await fetch(`${apiBase}/sanctum/csrf-cookie`, {
          credentials: "include",
        });

        const response = await fetch(
          `${apiBase}/api/admin/dashboard/delete-form/${formId}`,
          {
            credentials: "include",
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${localStorage.getItem("auth_token")}`,
            },
          }
        );

        const data = await response.json();

        if (!response.ok) {
          Swal.fire("Error", data.message || "Failed to delete document", "error");
          return;
        }

        Swal.fire("Deleted!", "The document has been deleted.", "success");

        clearCache(); 

        if (forms.length === 1 && pageFromUrl > 1) {
          handlePageChange(pageFromUrl - 1);
        } else {
          fetchData(pageFromUrl, true); 
        }
      } catch (err) {
        Swal.fire("Error", err.message || "Failed to delete document", "error");
      }
    }
  };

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
                    <p className="mb-2">Manage and upload employee forms here</p>
                  </div>
                </div>
                <div className="col-auto">
                  <div className="breadcrumbs">
                    <a href="#">Home </a>
                    <span><i className="ri-arrow-right-s-line" /></span>
                    <a href="#">Forms & Documents</a>
                  </div>
                  <Link to={PATHS.ADMIN_UPLOAD_FORMS} className="btn btn-primary mt-10">
                    Upload
                  </Link>
                </div>
              </div>
            </div>

            {errors?.general && <div className="alert alert-danger">{errors?.general}</div>}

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
                                <p className="mb-1">{formatDate(form.created_at)}</p>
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
                                  <i className="ri-delete-bin-line fs-24" style={{ color: "#dc3545" }} />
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