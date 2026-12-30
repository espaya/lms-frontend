import MyHeader from "../../../components/MyHeader";
import Sidebar from "../../../components/Sidebar";
import Nav from "../single_user/Nav";
import { PATHS } from "../../../router";
import { useParams, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import Spinner from "../../../components/Spinner";
import FetchAllEmployeeForms from "../../../controller/admin/AllFormsController";
import { formatDate } from "../../../utils/DateFormatter";
import timeAgo from "../../../utils/TimeAgo";
import Cookies from "js-cookie"; // 🚨 Added missing import

export default function SingleUserForms() {
  setTimeout(() => {
    window.location.reload();
  }, 2000);

  const { username } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [allForms, setAllForms] = useState({});
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const apiBase = import.meta.env.VITE_API_URL;

  // Fetch user's signed forms data
  useEffect(() => {
    FetchAllEmployeeForms(
      setLoading,
      setErrors,
      setAllForms,
      apiBase,
      username,
    );
  }, [username, apiBase]);

  // 🚨 Fetch ALL template pages with Auth Headers
  useEffect(() => {
    const fetchAllTemplates = async () => {
      try {
        const authToken = localStorage.getItem("auth_token");
        const csrfToken = Cookies.get("XSRF-TOKEN");

        // Ensure we have a CSRF cookie
        await fetch(`${apiBase}/sanctum/csrf-cookie`, {
          credentials: "include",
        });

        let allTemplates = [];
        let currentPage = 1;
        let lastPage = 1;

        do {
          const res = await fetch(
            `${apiBase}/api/admin/dashboard/get-forms?page=${currentPage}`,
            {
              credentials: "include",
              method: "GET",
              headers: {
                Authorization: `Bearer ${authToken}`, // 🚨 Added Auth Header
                "X-XSRF-TOKEN": csrfToken ? decodeURIComponent(csrfToken) : "",
                Accept: "application/json",
                "Content-Type": "application/json",
              },
            },
          );

          if (!res.ok) {
            throw new Error(`Failed to fetch templates: ${res.statusText}`);
          }

          const data = await res.json();

          if (data.success && data.data) {
            allTemplates = [...allTemplates, ...data.data];
            lastPage = data.pagination.last_page;
          }
          currentPage++;
        } while (currentPage <= lastPage);

        setUploadedFiles(allTemplates);
      } catch (err) {
        console.error("Failed to fetch document templates:", err);
        setErrors((prev) => ({ ...prev, templates: err.message }));
      }
    };

    fetchAllTemplates();
  }, [apiBase]);

  // 🚨 Exact mapping instead of .includes() to prevent false positives
  const getFormKeyFromName = (formName) => {
    const mapping = {
      "Application Form": "application_form",
      "Attendance & Tardiness": "attendance_tardiness",
      "Confidentiality Agreement": "confidentiality_information",
      "Criminal History Search": "criminal_history_search",
      "Disclaimer & Waiver": "disclaimer_waiver_liability",
      "Drug Testing Policy": "drug_testing_policy",
      "Employee Agreement": "employee_agreement",
      "Employee Conduct": "employee_conduct",
      "Employee Dress Code": "employee_dress_code",
      "Employee Handbook": "employee_handbook",
      "Employee Orientation": "employee_orientation",
      "Employee Reference Check": "employee_reference_check",
      "Employee Safety": "employee_safety",
      "Health & Safety Agreement": "health_safety_agreement",
      "Home Health Aide": "home_health_aide",
      "Infection Control": "infection_control",
      "Non-Compete Agreement": "non_compete_agreement",
      "Policies & Procedures Orientation Acknowledgement": "policy_procedure",
      "Reporting - Abuse, Neglect, Exploitation": "reporting",
      "Sexual Harassment": "sexual_harassment",
      "Smoking Policy": "smoking",
      "Sworn Disclosure Agreement": "sworn_disclosure",
      "Universal Precautions Training Document": "universal_precaution",
      "Verification of Professional License": "verification",
    };

    // Check exact match first
    if (mapping[formName]) return mapping[formName];

    // Fallback to includes for slight variations
    const name = formName.toLowerCase();
    if (name.includes("application")) return "application_form";
    if (name.includes("attendance")) return "attendance_tardiness";
    if (name.includes("confidentiality")) return "confidentiality_information";
    if (name.includes("criminal")) return "criminal_history_search";
    if (name.includes("disclaimer")) return "disclaimer_waiver_liability";
    if (name.includes("drug")) return "drug_testing_policy";
    if (name.includes("conduct")) return "employee_conduct";
    if (name.includes("dress code")) return "employee_dress_code";
    if (name.includes("handbook")) return "employee_handbook";
    if (name.includes("orientation")) return "employee_orientation";
    if (name.includes("reference")) return "employee_reference_check";
    if (name.includes("safety agreement")) return "health_safety_agreement";
    if (name.includes("safety")) return "employee_safety";
    if (name.includes("home health") || name.includes("job description"))
      return "home_health_aide";
    if (name.includes("infection")) return "infection_control";
    if (name.includes("non-compete")) return "non_compete_agreement";
    if (name.includes("policies")) return "policy_procedure";
    if (name.includes("reporting")) return "reporting";
    if (name.includes("sexual")) return "sexual_harassment";
    if (name.includes("smoking")) return "smoking";
    if (name.includes("sworn")) return "sworn_disclosure";
    if (name.includes("universal")) return "universal_precaution";
    if (name.includes("verification")) return "verification";

    return null;
  };

  // Form Definitions
  const formDefinitions = [
    {
      key: "application_form",
      name: "Application Form",
      dateField: "created_at",
      path: PATHS.SIGNED_APPLICATION,
    },
    {
      key: "attendance_tardiness",
      name: "Attendance & Tardiness",
      dateField: "created_at",
      path: PATHS.SIGNED_ATTENDANCE,
    },
    {
      key: "confidentiality_information",
      name: "Confidentiality Agreement",
      dateField: "created_at",
      path: PATHS.SIGNED_CONFIDENTIALITY,
    },
    {
      key: "criminal_history_search",
      name: "Criminal History Search",
      dateField: "created_at",
      path: PATHS.SIGNED_CRIMINAL,
    },
    {
      key: "disclaimer_waiver_liability",
      name: "Disclaimer & Waiver",
      dateField: "created_at",
      path: PATHS.SIGNED_DISCLAIMER,
    },
    {
      key: "drug_testing_policy",
      name: "Drug Testing Policy",
      dateField: "created_at",
      path: PATHS.SIGNED_DRUG_TESTING,
    },
    {
      key: "employee_agreement",
      name: "Employee Agreement",
      dateField: "created_at",
      path: PATHS.SIGNED_EMPLOYEE_AGREEMENT,
    },
    {
      key: "employee_conduct",
      name: "Employee Conduct",
      dateField: "created_at",
      path: PATHS.SIGNED_EMPLOYEE_CONDUCT,
    },
    {
      key: "employee_dress_code",
      name: "Employee Dress Code",
      dateField: "created_at",
      path: PATHS.SIGNED_DRESS_CODE,
    },
    {
      key: "employee_handbook",
      name: "Employee Handbook",
      dateField: "created_at",
      path: PATHS.SIGNED_EMPLOYEE_HANDBOOK,
    },
    {
      key: "employee_orientation",
      name: "Employee Orientation",
      dateField: "created_at",
      path: PATHS.SIGNED_EMPLOYEE_ORIENTATION,
    },
    {
      key: "employee_reference_check",
      name: "Employee Reference Check",
      dateField: "created_at",
      path: PATHS.SIGNED_EMPLOYEE_REFERENCE_CHECK,
    },
    {
      key: "employee_safety",
      name: "Employee Safety",
      dateField: "created_at",
      path: PATHS.SIGNED_CELLULAR_USE,
    },
    {
      key: "health_safety_agreement",
      name: "Health & Safety Agreement",
      dateField: "created_at",
      path: PATHS.SIGNED_HEALTH_SAFETY,
    },
    {
      key: "home_health_aide",
      name: "Home Health Aide",
      dateField: "created_at",
      path: PATHS.SIGNED_EMPLOYEE_HHA,
    },
    {
      key: "infection_control",
      name: "Infection Control",
      dateField: "created_at",
      path: PATHS.SIGNED_INFECTION_CONTROL,
    },
    {
      key: "non_compete_agreement",
      name: "Non-Compete Agreement",
      dateField: "created_at",
      path: PATHS.SIGNED_NON_COMPETE,
    },
    {
      key: "policy_procedure",
      name: "Policy & Procedure",
      dateField: "created_at",
      path: PATHS.SIGNED_POLICY_PROCEDURE,
    },
    {
      key: "reporting",
      name: "Reporting",
      dateField: "created_at",
      path: PATHS.SIGNED_REPORTING,
    },
    {
      key: "sexual_harassment",
      name: "Sexual Harassment Policy",
      dateField: "created_at",
      path: PATHS.SIGNED_SEXUAL_HARASSMENT,
    },
    {
      key: "smoking",
      name: "Smoking Policy",
      dateField: "created_at",
      path: PATHS.SIGNED_SMOKING,
    },
    {
      key: "sworn_disclosure",
      name: "Sworn Disclosure",
      dateField: "created_at",
      path: PATHS.SIGNED_DISCLOSURE,
    },
    {
      key: "universal_precaution",
      name: "Universal Precaution",
      dateField: "created_at",
      path: PATHS.SIGNED_UNIVERSAL_PRECAUTION,
    },
    {
      key: "verification",
      name: "Verification of Professional License",
      dateField: "created_at",
      path: PATHS.SIGNED_VERIFICATION,
    },
  ];

  const getFormUrl = (pathObj) => {
    if (!pathObj) return "#";
    const path = pathObj.path || pathObj;
    return typeof path === "string" ? path.replace(":username", username) : "#";
  };

  const handleViewForm = (formDef, formData) => {
    const formUrl = getFormUrl(formDef.path);
    navigate(formUrl, {
      state: {
        formData: formData,
        formType: formDef.key,
        username: username,
        allForms: allForms,
      },
    });
  };

  const isFormSigned = (formDef) => {
    const formData = allForms?.[formDef.key];
    return formData && (formData[formDef.dateField] || formData.signed_at);
  };

  const completedCount = formDefinitions.filter(isFormSigned).length;

  return (
    <>
      <title>Forms - 1staccess Home Care</title>
      <div id="main-wrapper">
        <MyHeader />
        <Sidebar />
        <div className="content-body">
          <div className="container">
            <div className="page-title">
              <div className="row align-items-center justify-content-between">
                <div className="col-md-6">
                  <div className="page-title-content">
                    <h3>{username}</h3>
                    <p className="mb-2">Manage all forms signed by user</p>
                  </div>
                </div>
                <div className="col-auto">
                  <div className="breadcrumbs">
                    <a href="#">Profile </a>
                    <span>
                      <i className="ri-arrow-right-s-line"></i>
                    </span>
                    <a href="#">Forms</a>
                  </div>
                </div>
              </div>
            </div>

            <div className="row">
              <Nav username={username} />
              {loading ? (
                <Spinner />
              ) : (
                <div className="col-md-9">
                  <div className="card">
                    <div className="card-header">
                      <h4 className="card-title">User Forms</h4>
                      <p className="mb-0">
                        Total completed: {completedCount}/
                        {formDefinitions.length}
                      </p>
                    </div>
                    <div className="card-body">
                      {errors.general && (
                        <div className="alert alert-danger">
                          {errors.general}
                        </div>
                      )}
                      <div className="table-responsive table-icon">
                        <table className="table table-hover">
                          <thead>
                            <tr>
                              <th>Form</th>
                              <th>Date Signed</th>
                              <th>Status</th>
                              <th>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {formDefinitions.map((formDef) => {
                              const formData = allForms?.[formDef.key];
                              const isSigned = isFormSigned(formDef);
                              const signedDate = isSigned
                                ? formData[formDef.dateField] ||
                                  formData.signed_at
                                : null;

                              const uploadedFile = uploadedFiles.find(
                                (file) =>
                                  getFormKeyFromName(file.form_name) ===
                                  formDef.key,
                              );

                              return (
                                <tr key={formDef.key}>
                                  <td>
                                    <h6 className="mb-0">{formDef.name}</h6>
                                  </td>
                                  <td>
                                    {isSigned ? (
                                      <div>
                                        <div>{formatDate(signedDate)}</div>
                                        <small className="text-muted">
                                          {timeAgo(signedDate)}
                                        </small>
                                      </div>
                                    ) : (
                                      <span className="text-muted">
                                        Not signed
                                      </span>
                                    )}
                                  </td>
                                  <td>
                                    {isSigned ? (
                                      <span className="badge bg-success light">
                                        Completed
                                      </span>
                                    ) : (
                                      <span className="badge bg-danger light">
                                        Pending
                                      </span>
                                    )}
                                  </td>
                                  <td>
                                    <div className="d-flex justify-content-end">
                                      {isSigned ? (
                                        <div className="d-flex gap-2">
                                          <button
                                            className="btn btn-primary btn-xs light"
                                            title="View Form"
                                            onClick={() =>
                                              handleViewForm(formDef, formData)
                                            }
                                          >
                                            <i className="ri-eye-line"></i>
                                          </button>
                                        </div>
                                      ) : (
                                        <span className="text-muted">
                                          No actions available
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
