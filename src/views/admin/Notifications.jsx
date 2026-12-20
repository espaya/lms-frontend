import MyHeader from "../../components/MyHeader";
import Sidebar from "../../components/Sidebar";

export default function Notifications() {
  return (
    <>
 
      <div id="main-wrapper">
        <MyHeader/>
        <Sidebar/>
        <div className="content-body">
          <div className="container">
            <div className="page-title">
              <div className="row align-items-center justify-content-between">
                <div className="col-md-6">
                  <div className="page-title-content">
                    <h3>Notification</h3>
                    <p className="mb-2">Welcome to Edunet Notification page</p>
                  </div>
                </div>
                <div className="col-auto">
                  <div className="breadcrumbs">
                    <a href="#">Home </a>
                    <span>
                      <i className="ri-arrow-right-s-line" />
                    </span>
                    <a href="#">Notification</a>
                  </div>
                </div>
              </div>
            </div>
            <div className="row">
              <div className="col-xl-12">
                <div className="card">
                  <div className="card-header">
                    <h4 className="card-title">All Notification </h4>
                  </div>
                  <div className="card-body">
                    <div className="recent-notification">
                      <div className="lists">
                        <a
                          className="d-block pt-10 pb-10 border-bottom"
                          href="#"
                        >
                          <div className="d-flex align-items-center">
                            <span className="me-16 icon  bg-success-lighten text-success">
                              <i className="ri-check-line" />
                            </span>
                            <div>
                              <h6 className="mb-0 fs-14">
                                Device confirmation completed
                              </h6>
                              <span className="fs-13 text-muted">
                                020-11-04 12:00:23
                              </span>
                            </div>
                          </div>
                        </a>
                        <a
                          className="d-block pt-10 pb-10 border-bottom"
                          href="#"
                        >
                          <div className="d-flex align-items-center">
                            <span className="me-16 icon  bg-danger-lighten text-danger">
                              <i className="ri-close-line" />
                            </span>
                            <div>
                              <h6 className="mb-0 fs-14">
                                2FA verification failed
                              </h6>
                              <span className="fs-13 text-muted">
                                020-11-04 12:00:23
                              </span>
                            </div>
                          </div>
                        </a>
                        <a
                          className="d-block pt-10 pb-10 border-bottom"
                          href="#"
                        >
                          <div className="d-flex align-items-center">
                            <span className="me-16 icon  bg-warning-lighten text-warning">
                              <i className="ri-question-mark" />
                            </span>
                            <div>
                              <h6 className="mb-0 fs-14">
                                Phone verification pending
                              </h6>
                              <span className="fs-13 text-muted">
                                020-11-04 12:00:23
                              </span>
                            </div>
                          </div>
                        </a>
                        <a
                          className="d-block pt-10 pb-10 border-bottom"
                          href="#"
                        >
                          <div className="d-flex align-items-center">
                            <span className="me-16 icon  bg-warning-lighten text-warning">
                              <i className="ri-question-mark" />
                            </span>
                            <div>
                              <h6 className="mb-0 fs-14">
                                Phone verification pending
                              </h6>
                              <span className="fs-13 text-muted">
                                020-11-04 12:00:23
                              </span>
                            </div>
                          </div>
                        </a>
                      </div>
                    </div>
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
