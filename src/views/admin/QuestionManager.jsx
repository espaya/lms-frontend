import { useState, useEffect } from "react";
import MyHeader from "../../components/MyHeader";
import Sidebar from "../../components/Sidebar";
import Cookies from "js-cookie";
import Swal from "sweetalert2";
import StepThree from "./question_upload/StepThree";
import StepTwo from "./question_upload/StepTwo";
import StepOne from "./question_upload/StepOne";

export default function QuestionManager() {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const apiBase = import.meta.env.VITE_API_URL;
  const [allSubjects, setAllSubjects] = useState([]);
  const [allTopics, setAllTopics] = useState([]);
  const [uploadedFiles, setUploadedFiles] = useState([]);

  const [formData, setFormData] = useState({
    subject: "",
    topics: [""],
    questions: [
      {
        id: null,
        type: "mcq", // ⬅ Added type
        text: "",
        options: ["", "", "", ""],
        correctIndex: 0,
        correctAnswerText: "", // ⬅ Added for theory
      },
    ],
  });

  // === Topic Functions ===
  const addTopic = () => {
    setFormData((prev) => ({
      ...prev,
      topics: [...prev.topics, ""],
    }));
  };

  const updateTopic = (index, value) => {
    const updated = [...formData.topics];
    updated[index] = value;
    setFormData((prev) => ({ ...prev, topics: updated }));
  };

  const removeTopic = (index) => {
    if (formData.topics.length > 1) {
      const updated = [...formData.topics];
      updated.splice(index, 1);
      setFormData((prev) => ({ ...prev, topics: updated }));
    }
  };

  // === Question Functions ===
  const addQuestion = () => {
    setFormData((prev) => ({
      ...prev,
      questions: [
        ...prev.questions,
        {
          id: null,
          type: "mcq",
          text: "",
          options: ["", "", "", ""],
          correctIndex: 0,
          correctAnswerText: "",
        },
      ],
    }));
  };

  const updateQuestionText = (qIndex, text) => {
    setFormData((prev) => {
      const questions = [...prev.questions];
      questions[qIndex] = { ...questions[qIndex], text };
      return { ...prev, questions };
    });
  };

  const updateOption = (qIndex, optIndex, value) => {
    setFormData((prev) => {
      const questions = [...prev.questions];
      const options = [...questions[qIndex].options];
      options[optIndex] = value;
      questions[qIndex] = { ...questions[qIndex], options };
      return { ...prev, questions };
    });
  };

  const updateCorrectAnswer = (qIndex, correctIndex) => {
    setFormData((prev) => {
      const questions = [...prev.questions];
      questions[qIndex] = { ...questions[qIndex], correctIndex };
      return { ...prev, questions };
    });
  };

  // ⬇ NEW: Toggle between MCQ and Theory
  const updateQuestionType = (qIndex, newType) => {
    setFormData((prev) => {
      const questions = [...prev.questions];
      const q = questions[qIndex];

      questions[qIndex] = {
        ...q,
        type: newType,
        options:
          newType === "mcq"
            ? q.options.length > 0
              ? q.options
              : ["", "", "", ""]
            : [],
        correctIndex: newType === "mcq" ? 0 : null,
      };

      return { ...prev, questions };
    });
  };

  // ⬇ NEW: Update Theory Answer
  const updateTheoryAnswer = (qIndex, text) => {
    setFormData((prev) => {
      const questions = [...prev.questions];
      questions[qIndex] = { ...questions[qIndex], correctAnswerText: text };
      return { ...prev, questions };
    });
  };

  const removeQuestion = (qIndex) => {
    if (formData.questions.length > 1) {
      setFormData((prev) => {
        const questions = [...prev.questions];
        questions.splice(qIndex, 1);
        return { ...prev, questions };
      });
    }
  };

  // === Form Validation ===
  const validateForm = () => {
    const newErrors = {};

    if (!formData.subject.trim()) {
      newErrors.subject = "Subject is required";
    }

    if (formData.topics.some((topic) => !topic.trim())) {
      newErrors.topics = "All topics must have content";
    }

    if (formData.questions.some((q) => !q.text.trim())) {
      newErrors.questions = "All questions must have content";
    }

    // ⬇ Only validate options if it's an MCQ
    if (
      formData.questions.some(
        (q) => q.type === "mcq" && q.options.some((opt) => !opt.trim()),
      )
    ) {
      newErrors.options = "All options must have content";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // === Submit ===
  const handleSubmit = async (schedule = null) => {
    if (!validateForm()) return;

    setLoading(true);
    setErrors({});

    try {
      await fetch(`${apiBase}/sanctum/csrf-cookie`, {
        credentials: "include",
      });

      const csrfToken = Cookies.get("XSRF-TOKEN");
      const authToken = localStorage.getItem("auth_token");

      if (!authToken) {
        throw new Error("Authentication token not found");
      }

      const payload = new FormData();
      payload.append("subject", formData.subject);

      formData.topics.forEach((topic, i) =>
        payload.append(`topics[${i}]`, topic),
      );

      // ⬇ Send questions as JSON string so we can pass options, correctAnswers, and theory text
            payload.append(
        "questions",
        JSON.stringify(
          formData.questions.map((q) => {
            // Base payload for all questions
            const baseQuestion = {
              id: q.id ?? null,
              type: q.type ?? "mcq",
              text: q.text,
              correctAnswerText: q.correctAnswerText || "",
            };

            // Only add options and correctIndex if it's an MCQ
            if (q.type === "mcq") {
              baseQuestion.options = q.options;
              baseQuestion.correctIndex = q.correctIndex;
            }

            return baseQuestion;
          })
        )
      );

      // Append only one file
      if (uploadedFiles.length > 0) {
        payload.append("file", uploadedFiles[0]);
      }

      // Append the schedule data if the admin clicked "Schedule Quiz"
      if (schedule) {
        payload.append(
          "schedule",
          JSON.stringify({
            startDate: schedule.startDate,
            endDate: schedule.endDate,
            durationMinutes: schedule.durationMinutes,
          }),
        );
      }

      const response = await fetch(
        `${apiBase}/api/admin/dashboard/upload-questions`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${authToken}`,
            Accept: "application/json",
            "X-XSRF-TOKEN": csrfToken ? decodeURIComponent(csrfToken) : "",
          },
          body: payload,
          credentials: "include",
        },
      );

      const responseText = await response.text();
      const result = responseText ? JSON.parse(responseText) : {};

      if (!response.ok) {
        throw new Error(
          result.message ||
            result.errors?.join?.("\n") ||
            "Failed to upload questions",
        );
      }

      await Swal.fire({
        title: "Success!",
        text: result.message || "Questions uploaded successfully",
        icon: "success",
        confirmButtonText: "OK",
      });

      // Reset form
      setStep(1);
      setFormData({
        subject: "",
        topics: [""],
        questions: [
          {
            id: null,
            type: "mcq",
            text: "",
            options: ["", "", "", ""],
            correctIndex: 0,
            correctAnswerText: "",
          },
        ],
      });
    } catch (error) {
      Swal.fire({
        title: "Error!",
        text: error.message || "An error occurred during upload",
        icon: "error",
        confirmButtonText: "OK",
      });
    } finally {
      setLoading(false);
    }
  };

  // Get all subjects
  useEffect(() => {
    const fetchSubjects = async () => {
      try {
        await fetch(`${apiBase}/sanctum/csrf-cookie`, {
          credentials: "include",
        });

        const csrfToken = Cookies.get("XSRF-TOKEN");
        const authToken = localStorage.getItem("auth_token");

        const res = await fetch(`${apiBase}/api/subjects`, {
          method: "GET",
          credentials: "include",
          headers: {
            Authorization: `Bearer ${authToken}`,
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-XSRF-TOKEN": csrfToken ? decodeURIComponent(csrfToken) : "",
          },
        });

        const data = await res.json();

        if (!res.ok) {
          console.log(data.message);
        } else {
          setAllSubjects(data.data || []);
        }
      } catch (err) {
        console.error("Error fetching subjects:", err);
      }
    };

    fetchSubjects();
  }, [apiBase]);

  // Get all topics
  useEffect(() => {
    const fetchTopics = async () => {
      try {
        await fetch(`${apiBase}/sanctum/csrf-cookie`, {
          credentials: "include",
        });

        const csrfToken = Cookies.get("XSRF-TOKEN");
        const authToken = localStorage.getItem("auth_token");

        const res = await fetch(`${apiBase}/api/topics`, {
          method: "GET",
          credentials: "include",
          headers: {
            Authorization: `Bearer ${authToken}`,
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-XSRF-TOKEN": csrfToken ? decodeURIComponent(csrfToken) : "",
          },
        });

        const data = await res.json();

        if (!res.ok) {
          console.log(data.message);
        } else {
          setAllTopics(data.data || []);
        }
      } catch (err) {
        console.error("Error fetching topics:", err);
      }
    };

    fetchTopics();
  }, [apiBase]);

  // === UI ===
  return (
    <>
      <link
        rel="icon"
        type="image/png"
        sizes="16x16"
        href="assets/images/favicon.png"
      />
      <title>Question Manager - 1staccess Home Care</title>
      <div id="main-wrapper">
        <MyHeader />
        <Sidebar />
        <div className="content-body">
          <div className="container">
            <div className="page-title">
              <div className="row align-items-center justify-content-between">
                <div className="col-md-6">
                  <div className="page-title-content">
                    <h3>Add Questions</h3>
                    <p className="mb-2">
                      Add multiple choice or theory questions here
                    </p>
                  </div>
                </div>
                <div className="col-auto">
                  <div className="breadcrumbs">
                    <a href="#">Home </a>
                    <span>
                      <i className="ri-arrow-right-s-line" />
                    </span>
                    <a href="#">Manage Questions</a>
                    <span>
                      <i className="ri-arrow-right-s-line" />
                    </span>
                    <a href="#">Add Questions</a>
                  </div>
                  <div className="d-flex justify-content-between align-items-center">
                    <a
                      href="/admin/dashboard/all-questions"
                      className="btn btn-primary mt-10"
                    >
                      All Question
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {errors.general && (
              <div className="alert alert-danger">{errors.general}</div>
            )}

            <div className="card">
              <div className="card-body">
                {step === 1 && (
                  <StepOne
                    formData={formData}
                    allSubjects={allSubjects}
                    errors={errors}
                    setStep={setStep}
                    setFormData={setFormData}
                  />
                )}

                {step === 2 && (
                  <StepTwo
                    errors={errors}
                    allTopics={allTopics}
                    formData={formData}
                    updateTopic={updateTopic}
                    removeTopic={removeTopic}
                    addTopic={addTopic}
                    setStep={setStep}
                  />
                )}

                {step === 3 && (
                  <StepThree
                    formData={formData}
                    errors={errors}
                    loading={loading}
                    addQuestion={addQuestion}
                    handleSubmit={handleSubmit}
                    removeQuestion={removeQuestion}
                    setStep={setStep}
                    updateQuestionText={updateQuestionText}
                    updateOption={updateOption}
                    updateCorrectAnswer={updateCorrectAnswer}
                    updateQuestionType={updateQuestionType} // ⬅ Passed down!
                    updateTheoryAnswer={updateTheoryAnswer} // ⬅ Passed down!
                    uploadedFiles={uploadedFiles}
                    setUploadedFiles={setUploadedFiles}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
