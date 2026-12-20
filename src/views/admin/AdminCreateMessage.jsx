import { useState } from "react";
import MyHeader from "../../components/MyHeader";
import Sidebar from "../../components/Sidebar";
import Cookies from "js-cookie"

const API_URL = import.meta.env.VITE_API_URL;

export default function AdminCreateMessage() {
  const [deliveryType, setDeliveryType] = useState("now");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({
    type: "",
    message: "",
  });
  const [errors, setErrors] = useState({});

  const token = localStorage.getItem("auth_token");
  const csrfToken = Cookies.get("XSRF-TOKEN");

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isSubmitting) return;

    setIsSubmitting(true);
    setFeedback({ type: "", message: "" });
    setErrors({});

    try {
      const form = e.currentTarget;
      const formData = new FormData(form);

      const scheduledValue = formData.get("scheduled_at");

      const messageData = {
        category: formData.get("category"),
        subject: formData.get("subject")?.trim(),
        message: formData.get("message")?.trim(),
        delivery_type: deliveryType,
        ...(deliveryType === "scheduled" && {
          scheduled_at: scheduledValue
            ? new Date(scheduledValue).toISOString()
            : null,
        }),
      };

      if (
        deliveryType === "scheduled" &&
        (!scheduledValue || new Date(scheduledValue) <= new Date())
      ) {
        setErrors({
          scheduled_at: ["Please select a future date and time."],
        });
        return;
      }

      const response = await fetch(`${API_URL}/api/admin/messages`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-XSRF-TOKEN": csrfToken ? decodeURIComponent(csrfToken) : "",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(messageData),
      });

      const result = await response.json();

      if (!response.ok) {
        if (response.status === 422) {
          setErrors(result.errors || {});
          throw new Error(result.message || "Please check the form fields.");
        }

        if (response.status === 401) {
          throw new Error("Your session has expired. Please log in again.");
        }

        if (response.status === 403) {
          throw new Error("You are not authorized to send messages.");
        }

        throw new Error(result.message || "Unable to process your message.");
      }

      setFeedback({
        type: "success",
        message: result.message || "Message processed successfully.",
      });

      form.reset();
      setDeliveryType("now");
      setErrors({});
    } catch (error) {
      setFeedback({
        type: "danger",
        message: error.message || "Something went wrong. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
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
                    <h3>Create Message</h3>
                    <p className="mb-2">
                      Compose and send messages to your users
                    </p>
                  </div>
                </div>

                <div className="col-auto">
                  <div className="breadcrumbs">
                    <a href="#">Messages</a>
                    <span>
                      <i className="ri-arrow-right-s-line" />
                    </span>
                    <a href="#">Create Message</a>
                  </div>
                </div>
              </div>
            </div>

            <div className="row">
              <div className="col-12">
                <div className="card">
                  <div className="card-body">
                    {feedback.message && (
                      <div
                        className={`alert alert-${feedback.type} alert-dismissible fade show`}
                        role="alert"
                      >
                        {feedback.message}

                        <button
                          type="button"
                          className="btn-close"
                          onClick={() => setFeedback({ type: "", message: "" })}
                          aria-label="Close"
                        />
                      </div>
                    )}

                    <form
                      className="personal-info-valid"
                      onSubmit={handleSubmit}
                    >
                      <div className="info-group row">
                        {/* Message Category */}
                        <div className="col-xxl-6 col-xl-6 col-lg-6 mb-16">
                          <label className="form-label">Message Category</label>

                          <select
                            name="category"
                            className={`form-control ${
                              errors.category ? "is-invalid" : ""
                            }`}
                            defaultValue="general"
                            required
                            disabled={isSubmitting}
                          >
                            <option value="general">General</option>
                            <option value="announcement">Announcement</option>
                            <option value="birthday">Birthday</option>
                            <option value="forms">Forms</option>
                            <option value="support">Support</option>
                            <option value="training">Training</option>
                            
                            
                          </select>

                          {errors.category && (
                            <div className="invalid-feedback">
                              {errors.category[0]}
                            </div>
                          )}
                        </div>

                        {/* Subject */}
                        <div className="col-6 mb-16">
                          <label className="form-label">Subject</label>

                          <input
                            name="subject"
                            type="text"
                            className={`form-control ${
                              errors.subject ? "is-invalid" : ""
                            }`}
                            placeholder="Enter message subject"
                            maxLength={255}
                            required
                            disabled={isSubmitting}
                            autoComplete="off"
                          />

                          {errors.subject && (
                            <div className="invalid-feedback">
                              {errors.subject[0]}
                            </div>
                          )}
                        </div>

                        {/* Message */}
                        <div className="col-12 mb-16">
                          <label className="form-label">Message</label>

                          <textarea
                            name="message"
                            className={`form-control ${
                              errors.message ? "is-invalid" : ""
                            }`}
                            rows="7"
                            placeholder="Write your message here..."
                            maxLength={50000}
                            required
                            disabled={isSubmitting}
                            autoComplete="off"
                          />

                          {errors.message && (
                            <div className="invalid-feedback">
                              {errors.message[0]}
                            </div>
                          )}
                        </div>

                        {/* Delivery Method */}
                        <div className="col-12 mb-16">
                          <label className="form-label">Delivery Method</label>

                          <div className="d-flex flex-wrap gap-4">
                            <div className="form-check">
                              <input
                                className="form-check-input"
                                type="radio"
                                name="delivery_type"
                                id="sendNow"
                                value="now"
                                checked={deliveryType === "now"}
                                onChange={() => setDeliveryType("now")}
                                disabled={isSubmitting}
                              />

                              <label
                                className="form-check-label"
                                htmlFor="sendNow"
                              >
                                Send Immediately
                              </label>
                            </div>

                            <div className="form-check">
                              <input
                                className="form-check-input"
                                type="radio"
                                name="delivery_type"
                                id="scheduleMessage"
                                value="scheduled"
                                checked={deliveryType === "scheduled"}
                                onChange={() => setDeliveryType("scheduled")}
                                disabled={isSubmitting}
                              />

                              <label
                                className="form-check-label"
                                htmlFor="scheduleMessage"
                              >
                                Schedule Message
                              </label>
                            </div>
                          </div>
                        </div>

                        {/* Scheduled Date & Time */}
                        {deliveryType === "scheduled" && (
                          <div className="col-xxl-12 col-xl-12 col-lg-12 mb-16">
                            <label className="form-label">
                              Schedule Date & Time
                            </label>

                            <input
                              type="datetime-local"
                              name="scheduled_at"
                              className={`form-control ${
                                errors.scheduled_at ? "is-invalid" : ""
                              }`}
                              required
                              min={new Date(
                                Date.now() -
                                  new Date().getTimezoneOffset() * 60000,
                              )
                                .toISOString()
                                .slice(0, 16)}
                              disabled={isSubmitting}
                            />

                            {errors.scheduled_at && (
                              <div className="invalid-feedback">
                                {errors.scheduled_at[0]}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="mt-16 d-flex align-items-center flex-wrap gap-2">
                        <button
                          type="submit"
                          className={`btn ${
                            deliveryType === "now" ? "btn-success" : "btn-info"
                          }`}
                          disabled={isSubmitting}
                        >
                          {isSubmitting ? (
                            <>
                              <span
                                className="spinner-border spinner-border-sm me-2"
                                role="status"
                                aria-hidden="true"
                              />
                              Processing...
                            </>
                          ) : deliveryType === "now" ? (
                            <>
                              <i className="ri-send-plane-fill me-2 fs-4" />
                              Send Message
                            </>
                          ) : (
                            <>
                              <i className="ri-calendar-line me-2 fs-4" />
                              Schedule Message
                            </>
                          )}
                        </button>

                        <button
                          type="reset"
                          className="btn btn-danger"
                          disabled={isSubmitting}
                          onClick={() => {
                            setDeliveryType("now");
                            setErrors({});
                            setFeedback({ type: "", message: "" });
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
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
