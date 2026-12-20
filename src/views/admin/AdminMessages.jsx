import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import MyHeader from "../../components/MyHeader";
import Sidebar from "../../components/Sidebar";
import { formatDate } from "../../utils/DateFormatter";
import Cookies from "js-cookie";
import { PATHS } from "../../router";
import Swal from "sweetalert2";
import Spinner from "../../components/Spinner";

const API_URL = import.meta.env.VITE_API_URL;

const categoryLabels = {
  general: "General",
  announcement: "Announcement",
  training: "Training",
  support: "Support",
  forms: "Forms",
};

const statusClasses = {
  sent: "badge bg-success",
  scheduled: "badge bg-info",
  processing: "badge bg-warning text-dark",
  failed: "badge bg-danger",
};

export default function AdminMessages() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [deletingId, setDeletingId] = useState(null);

  const token = localStorage.getItem("auth_token");
  const csrfToken = Cookies.get("XSRF-TOKEN");

  const fetchMessages = useCallback(async (page = 1) => {
    setLoading(true);
    setError("");

    try {
      await fetch(`${API_URL}/sanctum/csrf-cookie`, {
        credentials: "include",
      });

      const response = await fetch(
        `${API_URL}/api/admin/messages/get?page=${page}`,
        {
          credentials: "include",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-XSRF-TOKEN": csrfToken ? decodeURIComponent(csrfToken) : "",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const result = await response.json();

      console.log(result)

      if (!response.ok) {
        throw new Error(result.message || "Unable to load messages.");
      }

      const pagination = result.data;

      setMessages(
        Array.isArray(pagination?.data)
          ? pagination.data
          : Array.isArray(pagination)
            ? pagination
            : [],
      );

      setCurrentPage(pagination?.current_page || 1);
      setLastPage(pagination?.last_page || 1);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMessages(currentPage);
  }, [fetchMessages, currentPage]);

  
const handleDelete = async (id) => {
  const result = await Swal.fire({
    title: "Delete Message?",
    text: "Are you sure you want to delete this message? This action cannot be undone.",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Yes, Delete",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#dc3545",
    cancelButtonColor: "#6c757d",
    reverseButtons: true,
    focusCancel: true,
  });

  if (!result.isConfirmed) return;

  setDeletingId(id);
  setError("");

  try {
    await fetch(`${API_URL}/sanctum/csrf-cookie`, {
      credentials: "include",
    });

    const response = await fetch(
      `${API_URL}/api/admin/messages/delete/${id}`,
      {
        method: "DELETE",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-XSRF-TOKEN": csrfToken
            ? decodeURIComponent(csrfToken)
            : "",
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const responseData = await response.json();

    if (!response.ok) {
      throw new Error(
        responseData.message || "Unable to delete message."
      );
    }

    await Swal.fire({
      title: "Deleted!",
      text: responseData.message || "Message deleted successfully.",
      icon: "success",
      confirmButtonColor: "#198754",
      timer: 2000,
      timerProgressBar: true,
    });

    await fetchMessages(currentPage);
  } catch (err) {
    setError(err.message || "Unable to delete message.");

    Swal.fire({
      title: "Error!",
      text: err.message || "Unable to delete message.",
      icon: "error",
      confirmButtonColor: "#dc3545",
    });
  } finally {
    setDeletingId(null);
  }
};


  return (
    <>
      <div id="main-wrapper">
        <MyHeader />
        <Sidebar />

        <div className="content-body">
          <div className="container">
            <div className="page-title">
              <div className="row align-items-center justify-content-between">
                <div className="col-md-6">
                  <div className="page-title-content">
                    <h3>Messages</h3>
                    <p className="mb-2">
                      Manage messages sent and scheduled for your users
                    </p>
                  </div>
                </div>

                <div className="col-auto">
                  <div className="breadcrumbs">
                    <a href="#">Home</a>
                    <span>
                      <i className="ri-arrow-right-s-line" />
                    </span>
                    <a href="#">Messages</a>
                  </div>
                </div>
              </div>
            </div>

            <div className="row">
              <div className="col-12">
                <div className="card transparent">
                  <div className="card-body">
                    {error && (
                      <div className="alert alert-danger" role="alert">
                        {error}
                      </div>
                    )}

                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
                      <h4 className="mb-0">All Messages</h4>

                      <Link
                        to={PATHS.ADMIN_CREATE_MESSAGES}
                        className="btn btn-success"
                      >
                        <i className="ri-add-line me-2" />
                        Create Message
                      </Link>
                    </div>

                    <div className="table-responsive">
                      <div className="rtable rtable--5cols rtable--collapse">
                        {/* Table Header */}
                        <div className="rtable-row rtable-row--head bg-transparent">
                          <div className="rtable-cell topic-cell column-heading text-dark">
                            <strong>Description</strong>
                          </div>

                          <div className="rtable-cell card-cell column-heading text-dark">
                            <strong>Category</strong>
                          </div>

                          <div className="rtable-cell date-cell column-heading text-dark">
                            <strong>Date</strong>
                          </div>

                          <div className="rtable-cell status-cell column-heading text-dark">
                            <strong>Status</strong>
                          </div>

                          <div className="rtable-cell receipt-cell column-heading text-dark">
                            <strong>Actions</strong>
                          </div>
                        </div>

                        {/* Loading State */}
                        {loading && (
                            <Spinner/>
                        )}

                        {/* Empty State */}
                        {!loading && messages.length === 0 && (
                          <div className="text-center py-5">
                            <i className="ri-mail-open-line fs-1 text-muted" />
                            <h5 className="mt-3">No messages found</h5>
                            <p className="text-muted mb-0">
                              Messages you create will appear here.
                            </p>
                          </div>
                        )}

                        {/* Message Rows */}
                        {!loading &&
                          messages.length > 0 &&
                          messages.map((item) => (
                            <div className="rtable-row" key={item.id}>
                              {/* Description */}
                              <div className="rtable-cell topic-cell">
                                <div className="rtable-cell--heading">
                                  Description
                                </div>

                                <div className="rtable-cell--content title-content">
                                  <h5>{item.subject}</h5>
                                  <p>
                                    {item.message?.length > 75
                                      ? `${item.message.substring(0, 75)}...`
                                      : item.message}
                                  </p>
                                </div>
                              </div>

                              {/* Category */}
                              <div className="rtable-cell card-cell">
                                <div className="rtable-cell--heading">
                                  Category
                                </div>

                                <div className="rtable-cell--content replay-link-content">
                                  {categoryLabels[item.category] ||
                                    item.category}
                                </div>
                              </div>

                              {/* Date */}
                              <div className="rtable-cell date-cell">
                                <div className="rtable-cell--heading">Date</div>

                                <div className="rtable-cell--content date-content">
                                  {item.status === "scheduled"
                                    ? formatDate(item.scheduled_at)
                                    : formatDate(
                                        item.sent_at || item.created_at,
                                      )}
                                </div>
                              </div>

                              {/* Status */}
                              <div className="rtable-cell rtable-cell--foot status-cell">
                                <div className="rtable-cell--heading">
                                  Status
                                </div>

                                <div className="rtable-cell--content purchase-content">
                                  <span
                                    className={
                                      statusClasses[item.status] ||
                                      "badge bg-secondary"
                                    }
                                  >
                                    {item.status
                                      ? item.status.charAt(0).toUpperCase() +
                                        item.status.slice(1)
                                      : "Unknown"}
                                  </span>
                                </div>
                              </div>

                              {/* Actions */}
                              <div className="rtable-cell rtable-cell--foot receipt-cell">
                                <div className="rtable-cell--heading">
                                  Actions
                                </div>

                                <div className="rtable-cell--content pdf-content d-flex align-items-center gap-2">
                                  <Link
                                    to={`/admin/dashboard/messages/${item.id}`}
                                    title="View Message"
                                  >
                                    <i className="ri-eye-line" />
                                  </Link>

                                  <a
                                    href="#"
                                    title="Delete Message"
                                    disabled={deletingId === item.id}
                                    onClick={() => handleDelete(item.id)}
                                  >
                                    {deletingId === item.id ? (
                                      <span className="spinner-border spinner-border-sm" />
                                    ) : (
                                      <i className="ri-delete-bin-line" />
                                    )}
                                  </a>
                                </div>
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>

                    {!loading && lastPage > 1 && (
                      <div className="d-flex justify-content-between align-items-center mt-4">
                        <button
                          type="button"
                          className="btn btn-light"
                          disabled={currentPage <= 1}
                          onClick={() => setCurrentPage((page) => page - 1)}
                        >
                          <i className="ri-arrow-left-line me-1" />
                          Previous
                        </button>

                        <span>
                          Page {currentPage} of {lastPage}
                        </span>

                        <button
                          type="button"
                          className="btn btn-light"
                          disabled={currentPage >= lastPage}
                          onClick={() => setCurrentPage((page) => page + 1)}
                        >
                          Next
                          <i className="ri-arrow-right-line ms-1" />
                        </button>
                      </div>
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
