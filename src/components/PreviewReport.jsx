import React, { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import MyHeader from "./MyHeader";
import Sidebar from "./Sidebar";
import Cookies from "js-cookie";
import Swal from "sweetalert2";
import ExportReport from "./admin/ExportReport";
import { formatDate } from "../utils/DateFormatter";

export default function PreviewReport() {
  const reportRef = useRef(null);
  const { id } = useParams();
  const [previewReport, setPreviewReport] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false); // ⬅ New saving state
  const apiBase = import.meta.env.VITE_API_URL;
  const [errors, setErrors] = useState({});

  // Grading State
  const [expandedUser, setExpandedUser] = useState(null);
  const [gradingAnswers, setGradingAnswers] = useState({});

  const csrfToken = Cookies.get("XSRF-TOKEN");
  const authToken = localStorage.getItem("auth_token");

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setErrors({});

      try {
        const [reportRes, questionRes] = await Promise.all([
          fetch(`${apiBase}/api/get-report-by-topic/${id}`, {
            credentials: "include",
            headers: {
              Authorization: `Bearer ${authToken}`,
              "X-XSRF-TOKEN": decodeURIComponent(csrfToken),
              Accept: "application/json",
            },
          }),
          fetch(`${apiBase}/api/topics/${id}/questions`, {
            credentials: "include",
            headers: {
              Authorization: `Bearer ${authToken}`,
              "X-XSRF-TOKEN": decodeURIComponent(csrfToken),
              Accept: "application/json",
            },
          }),
        ]);

        const reportData = await reportRes.json();
        const questionData = await questionRes.json();

        if (!reportRes.ok) {
          setErrors({
            general: reportData.message || "Failed to fetch reports",
          });
          return;
        }

        setPreviewReport(
          Array.isArray(reportData) ? reportData : reportData.data || []
        );
        setQuestions(questionData.questions || []);
      } catch (err) {
        setErrors({ general: err.message || "An error occurred" });
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [apiBase, id, authToken, csrfToken]);

  const hasTheoryQuestions = questions.some((q) => {
    const options = q.options;
    return (
      !options ||
      options === "[]" ||
      options === "" ||
      (Array.isArray(options) && options.length === 0)
    );
  });

  const handleOpenGrade = (report) => {
    if (expandedUser === report.id) {
      setExpandedUser(null);
      return;
    }

    let parsedAnswers = [];
    try {
      parsedAnswers =
        typeof report.answers === "string"
          ? JSON.parse(report.answers)
          : report.answers || [];
    } catch (e) {
      parsedAnswers = [];
    }

    const initialGrading = parsedAnswers.map((ans) => {
      const questionDetails = questions.find((q) => q.id == ans.question_id);

      const isTheoryQuestion = questionDetails
        ? !questionDetails.options ||
          questionDetails.options === "[]" ||
          questionDetails.options === "" ||
          (Array.isArray(questionDetails.options) &&
            questionDetails.options.length === 0)
        : ans.answer_text !== null && ans.answer_text !== undefined;

      const autoScore = isTheoryQuestion
        ? 0
        : ans.correct_index === ans.answer_index
          ? 1
          : 0;

      return {
        ...ans,
        is_correct: isTheoryQuestion ? ans.is_correct || false : autoScore === 1,
        earned_score: isTheoryQuestion ? ans.earned_score || 0 : autoScore,
        max_score: 1,
        is_theory: isTheoryQuestion,
      };
    });

    setGradingAnswers((prev) => ({
      ...prev,
      [report.id]: initialGrading,
    }));

    setExpandedUser(report.id);
  };

  const handleQuestionScoreChange = (reportId, qIndex, value) => {
    setGradingAnswers((prev) => {
      const updated = [...prev[reportId]];
      updated[qIndex].earned_score = Number(value);
      updated[qIndex].is_correct = Number(value) > 0;
      return { ...prev, [reportId]: updated };
    });
  };

  const handleToggleCorrect = (reportId, qIndex, isCorrect) => {
    setGradingAnswers((prev) => {
      const updated = [...prev[reportId]];
      updated[qIndex].is_correct = isCorrect;
      updated[qIndex].earned_score = isCorrect ? updated[qIndex].max_score : 0;
      return { ...prev, [reportId]: updated };
    });
  };

  const handleSaveScore = async (reportId) => {
    const updatedAnswers = gradingAnswers[reportId];
    setSaving(true); // ⬅ Start loading state

    try {
      const res = await fetch(
        `${apiBase}/api/admin/answers/${reportId}/score`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
            "X-XSRF-TOKEN": decodeURIComponent(csrfToken),
          },
          body: JSON.stringify({ answers: updatedAnswers }),
        }
      );

      if (res.ok) {
        await Swal.fire({
          icon: "success",
          title: "Success",
          text: "Grades saved successfully!",
          timer: 1500,
          showConfirmButton: false,
        });
        setExpandedUser(null);
        window.location.reload();
      } else {
        Swal.fire({
          icon: "error",
          title: "Error",
          text: "Failed to update score.",
        });
      }
    } catch (err) {
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "An error occurred while saving.",
      });
    } finally {
      setSaving(false); // ⬅ Stop loading state
    }
  };

  return (
    <>
      <title>Preview Report - 1staccess Home Care</title>
      <div id="main-wrapper">
        <MyHeader />
        <Sidebar />
        <div className="content-body">
          <div className="container">
            <div className="page-title">
              <div className="row align-items-center justify-content-between">
                <div className="col-md-6">
                  <div className="page-title-content">
                    <h3>Report Preview</h3>
                    <p className="mb-2">
                      Manage all monthly reports on quizzes here
                    </p>
                  </div>
                </div>
                <div className="col-auto">
                  <div className="breadcrumbs">
                    <a href="#">Home</a>
                    <span>
                      <i className="ri-arrow-right-s-line" />
                    </span>
                    <a href="#">Report Preview</a>
                  </div>
                  {previewReport.length > 0 && (
                    <ExportReport
                      reportRef={reportRef}
                      reports={previewReport}
                    />
                  )}
                </div>
              </div>
            </div>

            {errors.general && (
              <div className="alert alert-danger">Error: {errors.general}</div>
            )}

            {loading ? (
              <div className="text-center py-5">
                <div className="spinner-border text-primary" role="status">
                  <span className="visually-hidden">Loading...</span>
                </div>
              </div>
            ) : (
              <div className="row">
                <div className="col-12">
                  <div className="card transparent">
                    <div id="report" className="card-body" ref={reportRef}>
                      
                      {/* ⬇ THE TABLE */}
                      <div className="rtable rtable--5cols rtable--collapse">
                        <div className="rtable-row rtable-row--head bg-transparent">
                          <div className="rtable-cell topic-cell column-heading text-dark">
                            <strong>Name</strong>
                          </div>
                          <div className="rtable-cell id-cell column-heading text-dark">
                            <strong>Topic</strong>
                          </div>
                          <div className="rtable-cell date-cell column-heading text-dark">
                            <strong>Grade</strong>
                          </div>
                          <div className="rtable-cell amount-cell column-heading text-dark">
                            <strong>Signature</strong>
                          </div>
                          <div className="rtable-cell card-cell column-heading text-dark">
                            <strong>Action</strong>
                          </div>
                        </div>

                        {previewReport.map((report) => {
                          const currentGrading = gradingAnswers[report.id] || [];
                          const liveScore = currentGrading.reduce(
                            (sum, q) => sum + (Number(q.earned_score) || 0),
                            0
                          );

                          return (
                            <div key={report.id} className="rtable-row">
                              <div className="rtable-cell topic-cell">
                                <div className="rtable-cell--content title-content">
                                  <h5>
                                    {report.profile?.full_name ||
                                      report.user?.name}
                                  </h5>
                                  <p className="text-muted small">
                                    {report.user?.email || ""}
                                  </p>
                                </div>
                              </div>
                              <div className="rtable-cell id-cell">
                                <div className="rtable-cell--heading">
                                  Topic
                                </div>
                                <div className="rtable-cell--content date-content">
                                  {report.topic?.name || "Untitled"}
                                </div>
                              </div>
                              <div className="rtable-cell date-cell">
                                <div className="rtable-cell--heading">
                                  Grade
                                </div>
                                <div className="rtable-cell--content date-content">
                                  {expandedUser === report.id ? (
                                    <span className="text-primary fw-bold">
                                      {liveScore} / {currentGrading.length}
                                    </span>
                                  ) : (
                                    <span>
                                      {report.total > 0
                                        ? Math.round(
                                            (report.score / report.total) * 100
                                          )
                                        : 0}
                                      %
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="rtable-cell amount-cell">
                                <div className="rtable-cell--heading">
                                  Signature
                                </div>
                                <div className="rtable-cell--content access-link-content">
                                  {report.signature ? (
                                    <img
                                      src={`${apiBase}/view-answer-signature/${report.signature}`}
                                      alt="Signature"
                                      className="img-thumbnail"
                                    />
                                  ) : (
                                    <span className="text-muted">
                                      Not signed
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="rtable-cell card-cell">
                                <div className="rtable-cell--heading">
                                  Action
                                </div>
                                <div className="rtable-cell--content replay-link-content">
                                  {hasTheoryQuestions ? (
                                    <button
                                      className="btn btn-sm btn-primary"
                                      onClick={() => handleOpenGrade(report)}
                                    >
                                      {expandedUser === report.id
                                        ? "Close"
                                        : "Grade"}
                                    </button>
                                  ) : (
                                    <span className="text-muted small">
                                      Auto-graded
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* ⬇ EXPANDED GRADING SECTION */}
                      {expandedUser && (
                        <div className="mt-4">
                          {previewReport.map((report) => {
                            if (report.id !== expandedUser) return null;

                            const currentGrading = gradingAnswers[report.id] || [];

                            return (
                              <div
                                key={`grading-${report.id}`}
                                className="card border shadow-sm w-100"
                              >
                                <div className="card-header bg-light p-4">
                                  <h5 className="mb-0 fw-bold text-dark">
                                    Grading & Answers for{" "}
                                    {report.profile?.full_name ||
                                      report.user?.name}
                                  </h5>
                                </div>
                                <div className="card-body p-5">
                                  <ul className="list-group">
                                    {currentGrading.map((ans, idx) => {
                                      const qDetails = questions.find(
                                        (q) => q.id == ans.question_id
                                      );

                                      return (
                                        <li
                                          key={idx}
                                          className="list-group-item mb-4 shadow-sm p-4 rounded border"
                                        >
                                          <h6 className="fw-bold mb-3">
                                            Q{idx + 1}:{" "}
                                            {qDetails?.question_text ||
                                              "Question not found"}
                                          </h6>

                                          <div className="p-4 bg-light rounded border d-flex justify-content-between align-items-center">
                                            <div className="me-4">
                                              <span className="text-muted d-block small mb-2 text-uppercase fw-bold">
                                                Student's Answer:
                                              </span>
                                              <span className="fs-5 text-dark">
                                                {ans.answer_text
                                                  ? ans.answer_text
                                                  : ans.answer_index !== null
                                                    ? `Option ${ans.answer_index}`
                                                    : "No Answer"}
                                              </span>
                                            </div>

                                            {ans.is_theory && (
                                              <div className="d-flex align-items-center gap-4 bg-white p-3 border rounded">
                                                <div className="d-flex gap-3">
                                                  <button
                                                    className={`btn btn-lg px-4 ${ans.is_correct ? "btn-success" : "btn-outline-success"}`}
                                                    onClick={() =>
                                                      handleToggleCorrect(
                                                        report.id,
                                                        idx,
                                                        true
                                                      )
                                                    }
                                                  >
                                                    Correct
                                                  </button>
                                                  <button
                                                    className={`btn btn-lg px-4 ${!ans.is_correct ? "btn-danger" : "btn-outline-danger"}`}
                                                    onClick={() =>
                                                      handleToggleCorrect(
                                                        report.id,
                                                        idx,
                                                        false
                                                      )
                                                    }
                                                  >
                                                    Wrong
                                                  </button>
                                                </div>
                                                <div className="d-flex align-items-center gap-2">
                                                  <label className="fs-6 fw-bold mb-0">
                                                    Score:
                                                  </label>
                                                  <input
                                                    type="number"
                                                    className="form-control form-control-lg text-center"
                                                    style={{ width: "100px" }}
                                                    min="0"
                                                    max={ans.max_score}
                                                    value={ans.earned_score}
                                                    onChange={(e) =>
                                                      handleQuestionScoreChange(
                                                        report.id,
                                                        idx,
                                                        e.target.value
                                                      )
                                                    }
                                                  />
                                                </div>
                                              </div>
                                            )}
                                          </div>
                                        </li>
                                      );
                                    })}
                                  </ul>

                                  <div className="mt-4 text-end">
                                    <button
                                      className="btn btn-success btn-lg px-5 py-3 fs-5"
                                      onClick={() => handleSaveScore(report.id)}
                                      disabled={saving} // ⬅ Disable while saving
                                    >
                                      {saving ? (
                                        <>
                                          <span
                                            className="spinner-border spinner-border-sm me-2"
                                            role="status"
                                            aria-hidden="true"
                                          ></span>
                                          Saving grades...
                                        </>
                                      ) : (
                                        "Save Final Grades"
                                      )}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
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