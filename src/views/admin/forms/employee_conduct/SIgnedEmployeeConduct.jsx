import { useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import MyHeader from "../../../../components/MyHeader";
import Sidebar from "../../../../components/Sidebar";
import Nav from "../../single_user/Nav";
import { Link } from "react-router-dom";
import { formatDate } from "../../../../utils/DateFormatter";
import FetchAllEmployeeForms from "../../../../controller/admin/AllFormsController";
import Spinner from "../../../../components/Spinner";
import exportToWord from "../../../../utils/exportToWord";

export default function SignedEmployeeConductForms() {
  const { username } = useParams();
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const apiBase = import.meta.env.VITE_API_URL;
  const [allForms, setAllForms] = useState({});

  useEffect(() => {
    FetchAllEmployeeForms(
      setLoading,
      setErrors,
      setAllForms,
      apiBase,
      username,
    );
  }, [username, apiBase]);

  const fullname = allForms?.application_form?.profile?.full_name;
  const data = allForms?.employee_conduct;
  const title = "Employee Notification of Policy: Employee Conduct";

  return (
    <>
      <title>
        Employee Notification of Policy: Employee Conduct - 1staccess Home Care
      </title>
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
                    {/* MS Word Style Container */}
                    <div id="printArea">
                      <div className="word-doc">
                        {/* Header */}
                        <div
                          style={{ textAlign: "center", marginBottom: "40px" }}
                        >
                          <img
                            src="/assets/images/main_logo.png"
                            width={150}
                            alt="Company Logo"
                            style={{ marginBottom: "20px" }}
                          />
                          <h5
                            style={{
                              fontSize: "14pt",
                              margin: "0 0 10px 0",
                              fontWeight: "bold",
                            }}
                          >
                            1st Access Home Care Incorporated
                          </h5>
                          <p
                            style={{
                              margin: "5px 0",
                              fontSize: "12pt",
                              textAlign: "center",
                            }}
                          >
                            6600 Fieldtan Trail, Moseley, VA, 23120
                            <br />
                            Agency Phone: (+1) 804-818-3216
                          </p>
                          <h4
                            style={{
                              fontSize: "14pt",
                              margin: "20px 0",
                              fontWeight: "bold",
                            }}
                          >
                            Employee Notification of Policy: Employee Conduct
                          </h4>
                        </div>

                        {/* Body */}
                        <div className="col-12" style={{ padding: 0 }}>
                          <p style={{ marginBottom: "20px" }}>
                            Employee Name:{" "}
                            <strong>
                              <u>{fullname ?? "N/A"}</u>
                            </strong>
                          </p>

                          <p>
                            The Agency expects all employees to display high
                            standards of conduct when representing the Agency in
                            any manner or capacity. Non-compliance to expected
                            standards will result in disciplinary actions,
                            termination or reporting to the appropriate
                            regulatory authorities.
                          </p>

                          <p style={{ marginTop: "20px" }}>
                            Unacceptable conduct shall include but is not
                            limited to the following:
                          </p>
                          <ol
                            style={{
                              paddingLeft: "40px",
                              marginBottom: "24px",
                            }}
                          >
                            <li>Abuse, Neglect or Exploitation of clients.</li>
                            <li>
                              Acts of fraud, abuse, or illegal remuneration.
                            </li>
                            <li>Unsafe client care practices.</li>
                            <li>Use of illegal drugs.</li>
                            <li>
                              Intoxication or use of intoxicants while
                              conducting company business.
                            </li>
                            <li>Falsification of company records.</li>
                            <li>
                              Fighting or threatening behavior toward clients or
                              other employees.
                            </li>
                            <li>Sleeping on the job.</li>
                            <li>
                              Acceptance of gifts or gratuities from clients.
                            </li>
                            <li>Reportable conduct by an employee.</li>
                            <li>Insubordination.</li>
                          </ol>

                          <p style={{ marginTop: "20px" }}>
                            Method of monitoring employee behavior shall
                            include:
                          </p>
                          <ol
                            style={{
                              paddingLeft: "40px",
                              marginBottom: "24px",
                            }}
                          >
                            <li>Quality Improvement Activity.</li>
                            <li>Employee performance evaluations.</li>
                            <li>Clients complaints.</li>
                            <li>Supervisory visits.</li>
                            <li>Employee complaints.</li>
                          </ol>

                          <p>
                            Reports of unprofessional conduct will be
                            investigated by the employee’s immediate Supervisor.
                          </p>

                          <p>
                            <strong>
                              <em>
                                The Supervisor will document the complaint and
                                the investigation and make recommendations for
                                disciplinary actions. Disciplinary actions may
                                include but are not limited to:
                              </em>
                            </strong>
                          </p>
                          <ol
                            style={{
                              paddingLeft: "40px",
                              marginBottom: "24px",
                            }}
                          >
                            <li>
                              Verbal warning for minor incidents, stating the
                              unacceptable conduct, expected behavior and
                              expected time frames for change.
                            </li>
                            <li>
                              Written warning for the second episode of a minor
                              incident.
                            </li>
                            <li>
                              Suspension, termination or reporting to regulatory
                              authorities as severity of the behavior dictates.
                            </li>
                            <li>
                              All employees will be informed of the policy
                              related to employee conduct during the orientation
                              period.
                            </li>
                          </ol>

                          <p style={{ marginTop: "30px" }}>
                            I acknowledge that I have been oriented to agencies
                            policy regarding employee conduct and agree to
                            follow all guidelines, both written and verbal. I
                            understand that, if the guidelines, policies and
                            procedures are not followed, that I may be
                            immediately terminated. I also had the opportunity
                            to ask questions regarding this policy and I know
                            where it’s located for future reference.
                          </p>
                        </div>

                        {/* Signature Block */}
                        <div
                          style={{
                            marginTop: "60px",
                            pageBreakInside: "avoid",
                          }}
                        >
                          <table
                            style={{
                              width: "100%",
                              borderCollapse: "collapse",
                            }}
                          >
                            <tbody>
                              <tr>
                                <td
                                  style={{
                                    width: "50%",
                                    paddingBottom: "40px",
                                    verticalAlign: "bottom",
                                  }}
                                >
                                  <p style={{ margin: 0 }}>Employee Name:</p>
                                  <div
                                    style={{
                                      borderBottom: "1px solid #000",
                                      paddingBottom: "5px",
                                      marginTop: "5px",
                                    }}
                                  >
                                    <strong>{fullname ?? "N/A"}</strong>
                                  </div>
                                </td>
                                <td
                                  style={{
                                    width: "50%",
                                    paddingBottom: "40px",
                                    paddingLeft: "20px",
                                    verticalAlign: "bottom",
                                  }}
                                >
                                  <p style={{ margin: 0 }}>
                                    Employee Signature:
                                  </p>
                                  <div
                                    style={{
                                      borderBottom: "1px solid #000",
                                      paddingBottom: "5px",
                                      marginTop: "5px",
                                      height: "40px",
                                      display: "flex",
                                      alignItems: "flex-end",
                                    }}
                                  >
                                    {data?.signature ? (
                                      <img
                                        className="signature"
                                        src={`${apiBase}/storage/signature/${data.signature}`}
                                        alt="Signature"
                                        style={{
                                          maxHeight: "50px",
                                          maxWidth: "100%",
                                        }}
                                      />
                                    ) : (
                                      <em>No signature provided</em>
                                    )}
                                  </div>
                                </td>
                              </tr>
                              <tr>
                                <td style={{ paddingTop: "20px" }}>
                                  <p style={{ margin: 0 }}>Date:</p>
                                  <div
                                    style={{
                                      borderBottom: "1px solid #000",
                                      paddingBottom: "5px",
                                      marginTop: "5px",
                                      display: "inline-block",
                                      minWidth: "150px",
                                    }}
                                  >
                                    <strong>
                                      {formatDate(data?.created_at)}
                                    </strong>
                                  </div>
                                </td>
                                <td
                                  style={{
                                    paddingTop: "20px",
                                    paddingLeft: "20px",
                                  }}
                                >
                                  <p style={{ margin: 0 }}>
                                    Administrator/Designee Signature:
                                  </p>
                                  <div
                                    style={{
                                      borderBottom: "1px solid #000",
                                      paddingBottom: "5px",
                                      marginTop: "5px",
                                      height: "40px",
                                    }}
                                  >
                                    &nbsp;
                                  </div>
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons (Outside the Word Document style) */}
                    <div className="card-footer bg-white border-top-0 pt-0 pb-3 px-3">
                      <button
                        onClick={() => exportToWord({ fullname, title })}
                        className="btn btn-primary btn-lg me-2"
                      >
                        Print / Export to Word
                      </button>
                      <Link
                        onClick={() => window.history.back()}
                        className="btn btn-info btn-lg"
                      >
                        Back
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* CSS specific to rendering the MS Word Document look */}
      <style jsx="true">{`
        .bg-secondary-light {
          background-color: #f4f4f4; /* Grayish backdrop to highlight the "paper" */
        }
        .word-doc {
          font-family: "Times New Roman", Times, serif;
          font-size: 12pt;
          line-height: 1.5;
          color: #000;
          background-color: #fff;
          max-width: 850px; /* Simulates A4/Letter width */
          margin: 0 auto;
          padding: 1in; /* Standard Word margins */
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          min-height: 1100px; /* Gives it a paper-like appearance */
        }
        .word-doc h1,
        .word-doc h2,
        .word-doc h3,
        .word-doc h4,
        .word-doc h5,
        .word-doc h6 {
          color: #000;
          font-family: "Times New Roman", Times, serif;
        }
        .word-doc p,
        .word-doc li,
        .word-doc td,
        .word-doc strong,
        .word-doc u {
          font-family: "Times New Roman", Times, serif !important;
        }
        .word-doc p {
          text-align: justify;
          margin-bottom: 12px;
        }
        .word-doc ul,
        .word-doc ol {
          margin-bottom: 16px;
          padding-left: 40px;
        }
        .word-doc li {
          margin-bottom: 8px;
          text-align: justify;
        }

        @media print {
          body * {
            visibility: hidden;
          }
          .word-doc,
          .word-doc * {
            visibility: visible;
          }
          .word-doc {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            margin: 0;
            padding: 0;
            box-shadow: none;
            max-width: 100%;
          }
        }
      `}</style>
    </>
  );
}
