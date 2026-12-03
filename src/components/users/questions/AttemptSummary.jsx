import { useEffect, useState } from "react";
import Cookies from "js-cookie";
import { formatDate } from "../../../utils/DateFormatter";

export default function AttemptSummary({
  apiBase,
  topic,
  setErrors,
  score,
  isTheoryQuiz,
}) {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!topic) return;

    const fetchSummary = async () => {
      try {
        await fetch(`${apiBase}/sanctum/csrf-cookie`, {
          credentials: "include",
        });

        const csrfToken = Cookies.get("XSRF-TOKEN");
        const authToken = localStorage.getItem("auth_token");

        const response = await fetch(
          `${apiBase}/api/answers/summary/${topic}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${authToken}`,
              "X-XSRF-TOKEN": decodeURIComponent(csrfToken),
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            credentials: "include",
            cache: "no-store",
          },
        );

        const data = await response.json();

        if (!response.ok) {
          setErrors({ general: data.message });
          return;
        }
        setSummary(data);
        setError(null);
      } catch (err) {
        setErrors({ general: err.message });
        setSummary(null);
      }
    };

    fetchSummary();
    const intervalId = setInterval(fetchSummary, 10000);
    return () => clearInterval(intervalId);
  }, [apiBase, topic, setErrors]);

  if (error) {
    return (
      <div className="alert alert-danger mt-3">
        {error}
        {error.includes("Session expired") && (
          <button
            onClick={() => window.location.reload()}
            className="btn btn-link p-0 ms-2"
          >
            Refresh
          </button>
        )}
      </div>
    );
  }

  if (!summary) {
    return <div className="text-info mt-20">Loading summary...</div>;
  }

  // ⬇ ONLY show "Waiting" if it's a Theory quiz
  const isWaitingForGrade = isTheoryQuiz === true;

  // Calculate percentage safely (avoids division by zero)
  const scorePercentage =
    summary.total > 0 ? Math.round((summary.score / summary.total) * 100) : 0;

  return (
    <div className="alert alert-info mt-20">
      <strong>Attempt Summary:</strong>
      <p className="mb-0 mt-2">
        Attempted: {summary.total}
        <br />
        Score:{" "}
        {isWaitingForGrade
          ? "Waiting for results from Admin"
          : `${summary.score} / ${summary.total} (${scorePercentage}%)`}
        <br />
        Date: {`${formatDate(summary.created_at)}`}
      </p>
    </div>
  );
}
