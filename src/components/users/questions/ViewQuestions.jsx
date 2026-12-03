import { useState, useEffect, useContext, useRef } from "react";
import Swal from "sweetalert2";
import AttemptSummary from "./AttemptSummary";
import Cookies from "js-cookie";
import { AuthContext } from "../../../auth/AuthContext";
import SignatureCanvas from "react-signature-canvas";
import trimCanvas from "trim-canvas";
import fetchSubmittedAnswers from "../../../controller/user/FetchSubmittedAnswers";
import isAnswered from "../../../controller/user/IsAnswered";

export default function ViewQuestions({
  topic,
  questionsByTopic,
  handleAnswerChange,
  gradesByTopic,
  setGradesByTopic,
  studentAnswers,
  fileName,
}) {
  const questions = questionsByTopic[topic] || [];
  const apiBase = import.meta.env.VITE_API_URL;
  const [errors, setErrors] = useState({});
  const [submittedTopics, setSubmittedTopics] = useState({});
  const [loading, setLoading] = useState(false);
  const [submittedAnswers, setSubmittedAnswers] = useState({});
  const { user } = useContext(AuthContext);
  const [signature, setSignature] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const sigPadRef = useRef(null);
  const csrfToken = Cookies.get("XSRF-TOKEN");
  const [answered, setAnswered] = useState({});

  const safeParseOptions = (options) => {
    if (Array.isArray(options)) return options;
    if (!options) return [];
    if (typeof options === "string") {
      try {
        const parsed = JSON.parse(options);
        if (typeof parsed === "string") return JSON.parse(parsed);
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch (e) {
        return [options];
      }
    }
    return [];
  };

  const clearSignature = () => {
    sigPadRef.current.clear();
    setSignature("");
  };

  useEffect(() => {
    fetchSubmittedAnswers(
      topic,
      setSubmittedAnswers,
      setErrors,
      apiBase,
      csrfToken,
    );
  }, [submittedTopics, topic]);

  const captureSignature = () => {
    if (sigPadRef.current && !sigPadRef.current.isEmpty()) {
      const trimmed = trimCanvas.default
        ? trimCanvas.default(sigPadRef.current.getCanvas())
        : trimCanvas(sigPadRef.current.getCanvas());
      const sigData = trimmed.toDataURL("image/png");
      setSignature(sigData);
      return sigData;
    }
    Swal.fire({ title: "Error", text: "Please signature is required" });
    return null;
  };

  const handleSubmitAnswers = async (e, topicId) => {
    e.preventDefault();
    setLoading(true);
    setErrors({});
    const answers = studentAnswers[topicId] || {};
    const topicQuestions = questionsByTopic[topicId] || [];

    let correct = 0;
    let totalMCQs = 0;
    let totalTheories = 0;

    topicQuestions.forEach((q) => {
      const userAnswer = answers[q.id];
      const isTheory = !q.options || q.options === "[]" || q.options === "";

      if (isTheory) {
        totalTheories++;
      } else {
        totalMCQs++;
        if (userAnswer !== undefined && userAnswer === q.correct_index) {
          correct++;
        }
      }
    });

    const totalQuestions = topicQuestions.length;
    const startTime = new Date();
    const endTime = new Date();
    const timeTaken = `${(endTime - startTime) / 1000}s`;

    setGradesByTopic((prev) => ({
      ...prev,
      [topicId]: {
        attempted: Object.keys(answers).length,
        correct,
        total: totalQuestions,
        time: timeTaken,
      },
    }));

    if (totalMCQs > 0) {
      const scorePercentage = (correct / totalMCQs) * 100;
      if (scorePercentage < 80) {
        Swal.fire({
          icon: "warning",
          title: "Retake Required",
          text: `Your score is ${scorePercentage.toFixed(2)}%. You need at least 80% to submit. Please retake the quiz.`,
        });
        setLoading(false);
        return;
      }
    }

    const currentSignature = captureSignature();
    if (!currentSignature) {
      setErrors({ signature: ["Please provide a valid signature"] });
      return;
    }

    const payload = {
      topic_id: topicId,
      score: correct,
      total: totalQuestions,
      time: timeTaken,
      signature: currentSignature,
      declaration: agreed,
      answers: Object.entries(answers).map(([questionId, answerIndex]) => {
        const q = topicQuestions.find((q) => q.id == questionId);
        const isTheory = !q.options || q.options === "[]" || q.options === "";
        return {
          question_id: questionId,
          answer_index: isTheory ? null : answerIndex,
          answer_text: isTheory ? answerIndex : null,
          correct_index: q?.correct_index ?? null,
        };
      }),
    };

    try {
      const res = await fetch(`${apiBase}/api/answers`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("auth_token")}`,
          "X-XSRF-TOKEN": decodeURIComponent(csrfToken),
        },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrors(data.errors || { general: data.message });
        return;
      }

      setSubmittedTopics((prev) => ({ ...prev, [topicId]: true }));
      setSubmittedAnswers((prev) => ({ ...prev, [topicId]: payload.answers }));

      Swal.fire({
        icon: "success",
        title: "Success",
        text: data.message || "Answers submitted successfully!",
      });
    } catch (err) {
      setErrors({ general: err.message });
      Swal.fire({
        icon: "error",
        title: "Error",
        text: err.message || "Failed to submit answers",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    isAnswered(apiBase, setErrors, setAnswered, csrfToken, topic);
  }, [topic, apiBase, csrfToken]);

  // Calculate if the quiz is purely theory (for the UI)
  let totalMCQs = 0;
  questions.forEach((q) => {
    const parsedOptions = safeParseOptions(q.options);
    if (parsedOptions.length > 0) totalMCQs++;
  });
  const isTheoryQuiz = totalMCQs === 0 && questions.length > 0;

  return (
    <>
      {errors &&
        Object.values(errors).map((error, index) => (
          <div className="col-12 alert alert-danger" key={index}>
            <ul className="mb-0">
              <li>{error}</li>
            </ul>
          </div>
        ))}
      <p className="text-info mx-auto text-center">
        <a
          download={fileName}
          href={`${apiBase}/view-question-file/${fileName}`}
        >
          Download Handout Before Taking The Quiz
        </a>
      </p>

      <div className="rtable-row bg-light">
        <div className="rtable-cell" style={{ padding: "20px" }} colSpan={4}>
          {questions.length > 0 ? (
            <form
              onSubmit={(e) => handleSubmitAnswers(e, topic)}
              className="mb-4"
            >
              <ul className="list-group list-group-flush">
                {submittedAnswers[topic] && submittedAnswers[topic].length > 0
                  ? // REVIEW MODE
                    submittedAnswers[topic].map((answer, index) => {
                      const {
                        id,
                        question_text,
                        options,
                        correct_index,
                        user_answer,
                        answer_text, // ⬅ Grab the theory answer
                        is_correct,
                      } = answer;

                      const parsedOptions = safeParseOptions(options);
                      const isTheory = parsedOptions.length === 0;

                      // ⬇ The actual answer is either user_answer (MCQ) or answer_text (Theory)
                      const displayAnswer = user_answer || answer_text;

                      return (
                        <li key={id} className="list-group-item">
                          <strong>Q{index + 1}:</strong> {question_text}{" "}
                          {isTheory ? (
                            <span className="text-info ms-2">(Theory)</span>
                          ) : is_correct ? (
                            <span
                              style={{ color: "green", fontWeight: "bold" }}
                            >
                              ✅ Correct
                            </span>
                          ) : (
                            <span style={{ color: "red", fontWeight: "bold" }}>
                              ❌ Wrong
                            </span>
                          )}
                          <div className="mt-2">
                            {isTheory ? (
                              <div className="p-2 bg-white border rounded">
                                <strong>Your Answer:</strong>
                                <p className="mb-0 text-muted">
                                  {displayAnswer || "No answer provided."}
                                </p>
                              </div>
                            ) : (
                              parsedOptions.map((opt, i) => {
                                const isUserChoice = i === user_answer;
                                return (
                                  <div key={i} className="form-check">
                                    <input
                                      type="radio"
                                      checked={isUserChoice}
                                      disabled
                                      readOnly
                                      className="form-check-input"
                                    />
                                    <label className="form-check-label">
                                      {opt}
                                    </label>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </li>
                      );
                    })
                  : // ANSWERING MODE
                    questions.map((question, qIndex) => {
                      const parsedOptions = safeParseOptions(question.options);
                      const isTheory =
                        parsedOptions.length === 0 ||
                        question.options === "[]" ||
                        question.options === "" ||
                        question.options === null;

                      return (
                        <li key={question.id} className="list-group-item">
                          <strong>Q{qIndex + 1}:</strong>{" "}
                          {question.question_text}
                          <div className="mt-2">
                            {isTheory ? (
                              <textarea
                                className="form-control"
                                rows="3"
                                placeholder="Type your answer here..."
                                value={
                                  studentAnswers[topic]?.[question.id] || ""
                                }
                                onChange={(e) =>
                                  handleAnswerChange(
                                    topic,
                                    question.id,
                                    e.target.value,
                                  )
                                }
                              />
                            ) : (
                              parsedOptions.map((opt, i) => (
                                <div key={i} className="form-check">
                                  <input
                                    type="radio"
                                    name={`question-${question.id}`}
                                    value={i}
                                    className="form-check-input"
                                    required
                                    onChange={(e) =>
                                      handleAnswerChange(
                                        topic,
                                        question.id,
                                        parseInt(e.target.value),
                                      )
                                    }
                                  />
                                  <label className="form-check-label">
                                    {opt}
                                  </label>
                                </div>
                              ))
                            )}
                          </div>
                        </li>
                      );
                    })}
              </ul>

              {answered === false && (
                <>
                  <div className="mt-20">
                    <div>
                      <strong>Signature:</strong>
                      <p className="text-muted small">Please sign below</p>
                    </div>
                    <div className="mt-4 container">
                      <div className="row justify-content-left">
                        <div className="col-12 col-sm-10 col-md-8 col-lg-6">
                          <SignatureCanvas
                            penColor="black"
                            ref={sigPadRef}
                            canvasProps={{
                              className: "signature-canvas border w-100",
                              style: {
                                backgroundColor: "#f8f9fa",
                                height: "150px",
                              },
                            }}
                            onEnd={() => {
                              if (
                                sigPadRef.current &&
                                !sigPadRef.current.isEmpty()
                              ) {
                                const sigData = sigPadRef.current
                                  .getTrimmedCanvas()
                                  .toDataURL("image/png");
                                setSignature(sigData);
                              }
                            }}
                            minWidth={2}
                            maxWidth={4}
                            velocityFilterWeight={0.7}
                          />
                        </div>
                      </div>
                    </div>
                    <div className="d-flex gap-2 mt-20">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={clearSignature}
                      >
                        Clear Signature
                      </button>
                      {signature && (
                        <div className="ms-2">
                          <img
                            src={signature}
                            alt="Signature preview"
                            style={{
                              maxHeight: "40px",
                              border: "1px solid #ddd",
                              background: "white",
                              padding: "2px",
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                  {errors.signature && (
                    <div className="alert alert-danger mt-2">
                      {errors.signature[0]}
                    </div>
                  )}

                  <div className="form-check mt-20">
                    <input
                      type="checkbox"
                      id="declaration"
                      className="form-check-input"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                    />
                    <label htmlFor="declaration" className="form-check-label">
                      I declare that I have completed this quiz honestly and
                      without assistance.
                    </label>
                  </div>
                  {errors.declaration && (
                    <small className="text-danger mt-10">
                      {errors.declaration[0]}
                    </small>
                  )}

                  <button
                    type="submit"
                    className="btn btn-primary mt-20"
                    disabled={loading}
                  >
                    {loading ? "Processing..." : "Submit Answers"}
                  </button>
                </>
              )}

              <AttemptSummary
                apiBase={apiBase}
                topic={topic}
                setErrors={setErrors}
                score={gradesByTopic[topic]?.correct || 0}
                isTheoryQuiz={isTheoryQuiz} // ⬅ Pass this down
              />
            </form>
          ) : (
            <p>No questions found.</p>
          )}
        </div>
      </div>
    </>
  );
}
